import pytest

from app.auth import (
    SESSION_COOKIE,
    create_session_token,
    hash_password,
    verify_password,
    verify_session_token,
)
from app.config import Settings, get_settings
from app.date_utils import utc_now
from app.models import User
from tests.conftest import api_client_with_factory, run_api_test


async def _seed_user(factory, username="alice", user_id="user-alice", password="secret123"):
    now = utc_now()
    async with factory() as session:
        session.add(
            User(
                id=user_id,
                username=username,
                password_hash=hash_password(password),
                display_name="Alice",
                avatar_url=None,
                created_at=now,
                updated_at=now,
            )
        )
        await session.commit()


def test_password_hash_and_verify():
    stored = hash_password("secret123")
    assert stored.startswith("pbkdf2_sha256$")
    assert verify_password("secret123", stored) is True
    assert verify_password("wrong", stored) is False
    assert verify_password("secret123", "broken$hash") is False


def test_session_token_signature_and_expiry():
    settings = Settings(auth_mode="cookie", auth_session_secret="unit-test-secret")
    token = create_session_token("user-alice", settings, now=1000)
    assert verify_session_token(token, settings, now=1001) == "user-alice"
    assert verify_session_token(token + "x", settings, now=1001) is None
    assert verify_session_token(token, settings, now=1001 + settings.session_max_age) is None
    assert verify_session_token(None, settings, now=1001) is None
    no_secret = Settings(auth_mode="cookie", auth_session_secret="")
    assert verify_session_token(token, no_secret, now=1001) is None


def test_cookie_mode_login_profile_and_logout(monkeypatch):
    monkeypatch.setenv("AUTH_MODE", "cookie")
    monkeypatch.setenv("AUTH_SESSION_SECRET", "test-cookie-secret-123456")
    get_settings.cache_clear()

    async def scenario():
        async with api_client_with_factory() as (client, factory):
            await _seed_user(factory)
            assert (await client.get("/api/auth/me")).status_code == 401
            assert (await client.get("/api/tasks")).status_code == 401

            bad = await client.post(
                "/api/auth/login", json={"username": "alice", "password": "bad"}
            )
            assert bad.status_code == 401

            ok = await client.post(
                "/api/auth/login", json={"username": "ALICE", "password": "secret123"}
            )
            assert ok.status_code == 200
            assert ok.json()["id"] == "user-alice"
            cookie = ok.cookies.get(SESSION_COOKIE)
            assert cookie and "httponly" in ok.headers.get("set-cookie", "").lower()

            me = await client.get("/api/auth/me")
            assert me.status_code == 200
            assert me.json()["displayName"] == "Alice"
            assert me.json()["authMode"] == "cookie"

            # 客户端塞入别人的 userId 也必须被忽略，落到会话推导的 userId
            created = await client.post(
                "/api/tasks", json={"title": "读书", "userId": "someone-else"}
            )
            assert created.status_code == 201
            assert created.json()["userId"] == "user-alice"

            patched = await client.patch(
                "/api/auth/me",
                json={
                    "displayName": " 小明 ",
                    "avatarUrl": "data:image/png;base64,iVBORw0KGgo=",
                },
            )
            assert patched.status_code == 200
            assert patched.json()["displayName"] == "小明"
            assert patched.json()["avatarUrl"].startswith("data:image/png;base64,")

            bad_avatar = await client.patch(
                "/api/auth/me", json={"avatarUrl": "https://example.com/a.png"}
            )
            assert bad_avatar.status_code == 400

            cleared = await client.patch(
                "/api/auth/me", json={"displayName": None, "avatarUrl": None}
            )
            assert cleared.status_code == 200
            assert cleared.json().get("displayName") is None
            assert cleared.json().get("avatarUrl") is None

            # 第二个账号也必须能自愈默认数据，且看不到第一个账号的任务
            await _seed_user(factory, username="bob", user_id="user-bob")
            assert (await client.post("/api/auth/logout")).status_code == 204
            assert (await client.get("/api/auth/me")).status_code == 401
            bob_login = await client.post(
                "/api/auth/login", json={"username": "bob", "password": "secret123"}
            )
            assert bob_login.status_code == 200
            bob_tasks = await client.get("/api/tasks")
            assert bob_tasks.status_code == 200
            assert bob_tasks.json() == []
            bob_settings = await client.get("/api/settings")
            assert bob_settings.status_code == 200
            assert bob_settings.json()["userId"] == "user-bob"

            assert (await client.post("/api/auth/logout")).status_code == 204
            assert (await client.get("/api/auth/me")).status_code == 401

    try:
        run_api_test(scenario())
    finally:
        get_settings.cache_clear()


def test_dev_mode_bypasses_login(monkeypatch):
    monkeypatch.setenv("AUTH_MODE", "dev")
    get_settings.cache_clear()

    async def scenario():
        async with api_client_with_factory() as (client, _):
            me = await client.get("/api/auth/me")
            assert me.status_code == 200
            assert me.json()["id"] == "local-user"
            assert me.json()["authMode"] == "dev"
            patched = await client.patch("/api/auth/me", json={"displayName": "我"})
            assert patched.status_code == 200
            assert patched.json()["displayName"] == "我"

    try:
        run_api_test(scenario())
    finally:
        get_settings.cache_clear()
