"""账号密码哈希与签名会话 Cookie：userId 只由服务端从凭证推导。"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time

from fastapi import Response

from app.config import Settings

SESSION_COOKIE = "oneday_session"
PBKDF2_ITERATIONS = 200_000
AVATAR_DATA_URL_MAX = 512_000


def hash_password(password: str, iterations: int = PBKDF2_ITERATIONS) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    return f"pbkdf2_sha256${iterations}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, iter_text, salt_hex, digest_hex = stored.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_text)
        if iterations <= 0 or iterations > 1_000_000:
            return False
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
    except (ValueError, TypeError):
        return False
    actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    return hmac.compare_digest(actual, expected)


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(text: str) -> bytes:
    padding = "=" * (-len(text) % 4)
    return base64.urlsafe_b64decode(text + padding)


def create_session_token(
    user_id: str, settings: Settings, now: int | None = None
) -> str:
    key = settings.session_signing_key
    if key is None:
        raise RuntimeError("AUTH_SESSION_SECRET 未配置")
    issued = int(time.time()) if now is None else now
    payload = {"sub": user_id, "iat": issued, "exp": issued + settings.session_max_age}
    encoded = _b64url_encode(
        json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    )
    signature = _b64url_encode(hmac.new(key, encoded.encode("ascii"), hashlib.sha256).digest())
    return f"{encoded}.{signature}"


def verify_session_token(
    token: str | None, settings: Settings, now: int | None = None
) -> str | None:
    key = settings.session_signing_key
    if not token or key is None:
        return None
    parts = token.split(".")
    if len(parts) != 2:
        return None
    encoded, signature = parts
    expected = _b64url_encode(hmac.new(key, encoded.encode("ascii"), hashlib.sha256).digest())
    if not hmac.compare_digest(signature, expected):
        return None
    try:
        payload = json.loads(_b64url_decode(encoded))
    except (ValueError, UnicodeDecodeError):
        return None
    if not isinstance(payload, dict):
        return None
    user_id = payload.get("sub")
    expires = payload.get("exp")
    if not isinstance(user_id, str) or not user_id:
        return None
    if not isinstance(expires, (int, float)):
        return None
    current = int(time.time()) if now is None else now
    if expires <= current:
        return None
    return user_id


def set_session_cookie(response: Response, user_id: str, settings: Settings) -> None:
    response.set_cookie(
        key=SESSION_COOKIE,
        value=create_session_token(user_id, settings),
        httponly=True,
        samesite="lax",
        secure=settings.auth_cookie_secure,
        max_age=settings.session_max_age,
        path="/",
    )


def clear_session_cookie(response: Response, settings: Settings) -> None:
    response.delete_cookie(
        key=SESSION_COOKIE,
        httponly=True,
        samesite="lax",
        secure=settings.auth_cookie_secure,
        path="/",
    )


def is_valid_avatar_url(value: str | None) -> bool:
    if value is None:
        return True
    if len(value) > AVATAR_DATA_URL_MAX:
        return False
    return value.startswith(("data:image/jpeg;base64,", "data:image/png;base64,", "data:image/webp;base64,"))
