from collections.abc import AsyncIterator

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.routing import APIRoute
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import SESSION_COOKIE, verify_session_token
from app.config import get_settings
from app.db import get_session
from app.defaults import ensure_defaults
from app.models import User


async def get_user_id(
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> str:
    """从服务端配置/会话凭证推导当前用户，忽略客户端传入的任何 userId。"""
    settings = get_settings()
    if settings.auth_mode == "dev":
        return settings.dev_user_id
    if settings.auth_mode != "cookie":
        raise HTTPException(status_code=401, detail="未实现登录凭证校验")
    if settings.session_signing_key is None:
        raise HTTPException(status_code=503, detail="未配置 AUTH_SESSION_SECRET")
    user_id = verify_session_token(request.cookies.get(SESSION_COOKIE), settings)
    if user_id is None:
        raise HTTPException(status_code=401, detail="未登录或登录已过期")
    exists = await session.scalar(select(User.id).where(User.id == user_id).limit(1))
    if exists is None:
        raise HTTPException(status_code=401, detail="账号不存在或已失效")
    return user_id


async def get_ready_session(
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_session),
) -> AsyncIterator[AsyncSession]:
    await ensure_defaults(session, user_id)
    yield session


class CleanRoute(APIRoute):
    """默认省略 None 字段，与前端 TS 可选字段语义一致。"""

    def __init__(self, path: str, endpoint, **kwargs) -> None:
        kwargs["response_model_exclude_none"] = True
        super().__init__(path, endpoint, **kwargs)


class CleanRouter(APIRouter):
    def __init__(self, **kwargs) -> None:
        kwargs.setdefault("route_class", CleanRoute)
        super().__init__(**kwargs)


async def get_or_404(result, detail: str = "not found"):
    if result is None:
        raise HTTPException(status_code=404, detail=detail)
    return result
