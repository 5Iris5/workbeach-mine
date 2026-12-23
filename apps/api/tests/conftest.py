import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.db import get_session
from app.main import app
from app.models import Base


def run_api_test(coro):
    """在单个事件循环内跑完测试，避免 async engine 跨 loop 复用。"""
    return asyncio.run(coro)


@asynccontextmanager
async def sqlite_factory():
    """创建内存 SQLite 会话工厂，供测试直接构造 engine / executor。"""
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    try:
        yield factory
    finally:
        await engine.dispose()


@asynccontextmanager
async def api_client_with_factory():
    """同时返回测试客户端与同一内存库的会话工厂，便于测试直接驱动 engine。"""
    async with sqlite_factory() as factory:
        async def override_session():
            async with factory() as session:
                yield session

        app.dependency_overrides[get_session] = override_session
        client = httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        )
        try:
            yield client, factory
        finally:
            await client.aclose()
            app.dependency_overrides.clear()


@asynccontextmanager
async def api_client() -> AsyncIterator[httpx.AsyncClient]:
    async with api_client_with_factory() as (client, _):
        yield client
