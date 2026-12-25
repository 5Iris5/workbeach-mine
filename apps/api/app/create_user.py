"""命令行维护预置账号（不开放注册）。

用法：
  python -m app.create_user --username guester --password "你的密码" [--display-name "Guester"] [--id local-user]
"""

from __future__ import annotations

import argparse
import asyncio
import re

from sqlalchemy import select

from app.auth import hash_password
from app.date_utils import utc_now
from app.db import SessionLocal
from app.models import User

USERNAME_PATTERN = re.compile(r"^[a-zA-Z0-9_.-]{2,64}$")


async def create_or_update_user(
    username: str,
    password: str,
    user_id: str | None = None,
    display_name: str | None = None,
) -> tuple[User, bool]:
    normalized = username.strip().lower()
    if not USERNAME_PATTERN.fullmatch(normalized):
        raise ValueError("用户名需为 2~64 位字母、数字、下划线、点或连字符")
    if len(password) < 6:
        raise ValueError("密码至少 6 位")

    async with SessionLocal() as session:
        user = await session.scalar(
            select(User).where(User.username == normalized).limit(1)
        )
        created = user is None
        now = utc_now()
        if user is None:
            if user_id:
                existing = await session.scalar(
                    select(User).where(User.id == user_id).limit(1)
                )
                if existing is not None:
                    raise ValueError(f"用户 ID {user_id} 已存在（username={existing.username}）")
            user = User(
                id=user_id or normalized,
                username=normalized,
                password_hash=hash_password(password),
                display_name=display_name.strip() if display_name else None,
                created_at=now,
                updated_at=now,
            )
            session.add(user)
        else:
            user.password_hash = hash_password(password)
            if display_name is not None:
                user.display_name = display_name.strip() or None
            user.updated_at = now
        await session.commit()
        await session.refresh(user)
        return user, created


def main() -> None:
    parser = argparse.ArgumentParser(description="创建或更新 ONE DAY 预置账号")
    parser.add_argument("--username", required=True, help="登录账号名")
    parser.add_argument("--password", required=True, help="登录密码（至少 6 位）")
    parser.add_argument("--id", dest="user_id", help="指定 userId（迁移旧 local-user 数据时用）")
    parser.add_argument("--display-name", help="显示名")
    args = parser.parse_args()
    try:
        user, created = asyncio.run(
            create_or_update_user(
                args.username, args.password, args.user_id, args.display_name
            )
        )
    except ValueError as exc:
        parser.error(str(exc))
    action = "已创建" if created else "已更新密码"
    print(f"{action}: username={user.username} userId={user.id}")


if __name__ == "__main__":
    main()
