"""登录、登出与个人资料（显示名、头像）：userId 仅从服务端会话推导。"""

from __future__ import annotations

import secrets
from fastapi import Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import (
    clear_session_cookie,
    hash_password,
    is_valid_avatar_url,
    set_session_cookie,
    verify_password,
)
from app.config import get_settings
from app.db import get_session
from app.date_utils import utc_now
from app.deps import CleanRouter, get_user_id
from app.models import User
from app.schemas import LoginRequest, UserProfileOut, UserProfilePatch

router = CleanRouter(prefix="/api/auth", tags=["auth"])


def _profile(user: User, auth_mode: str) -> UserProfileOut:
    return UserProfileOut(
        id=user.id,
        username=user.username,
        display_name=user.display_name,
        avatar_url=user.avatar_url,
        auth_mode=auth_mode,
    )


@router.post("/login", response_model=UserProfileOut)
async def login(
    payload: LoginRequest,
    response: Response,
    session: AsyncSession = Depends(get_session),
):
    settings = get_settings()
    username = payload.username.strip().lower()
    user = await session.scalar(
        select(User).where(User.username == username).limit(1)
    )
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="账号或密码错误")
    set_session_cookie(response, user.id, settings)
    return _profile(user, settings.auth_mode)


@router.post("/logout", status_code=204)
async def logout(response: Response):
    clear_session_cookie(response, get_settings())
    response.status_code = 204
    return response


@router.get("/me", response_model=UserProfileOut)
async def get_me(
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_session),
):
    settings = get_settings()
    user = await session.scalar(select(User).where(User.id == user_id).limit(1))
    if user is None:
        return UserProfileOut(
            id=user_id,
            username=user_id,
            display_name=None,
            avatar_url=None,
            auth_mode=settings.auth_mode,
        )
    return _profile(user, settings.auth_mode)


@router.patch("/me", response_model=UserProfileOut)
async def patch_me(
    payload: UserProfilePatch,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_session),
):
    settings = get_settings()
    user = await session.scalar(select(User).where(User.id == user_id).limit(1))
    if user is None:
        # dev 模式允许首次修改资料时按需建账号，绑定当前 dev_user_id
        user = User(
            id=user_id,
            username=user_id,
            password_hash=hash_password(secrets.token_urlsafe(24)),
            created_at=utc_now(),
            updated_at=utc_now(),
        )
        session.add(user)

    fields = payload.model_fields_set
    if "display_name" in fields:
        name = payload.display_name.strip() if payload.display_name else ""
        if len(name) > 40:
            raise HTTPException(status_code=400, detail="显示名最多 40 个字符")
        user.display_name = name or None
    if "avatar_url" in fields:
        if not is_valid_avatar_url(payload.avatar_url):
            raise HTTPException(status_code=400, detail="头像格式不支持或过大")
        user.avatar_url = payload.avatar_url

    user.updated_at = utc_now()
    await session.commit()
    await session.refresh(user)
    return _profile(user, settings.auth_mode)
