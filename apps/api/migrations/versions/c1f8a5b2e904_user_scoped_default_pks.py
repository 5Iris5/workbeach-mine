"""内置默认表主键改为 (id, user_id) 以支持多用户隔离

Revision ID: c1f8a5b2e904
Revises: 9d4e2b7a1c30
"""

from collections.abc import Sequence

from alembic import op

revision: str = "c1f8a5b2e904"
down_revision: str | Sequence[str] | None = "9d4e2b7a1c30"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = ("user_settings", "habits", "health_goals", "focus_topics")


def upgrade() -> None:
    # ensure_defaults 使用固定 id（default / health-* / other），单列 id 主键会导致多用户冲突
    for table in TABLES:
        op.drop_constraint(f"{table}_pkey", table, type_="primary")
        op.create_primary_key(f"{table}_pkey", table, ["id", "user_id"])


def downgrade() -> None:
    # 仅当每个 id 在表中不跨用户重复时才可安全回退
    for table in TABLES:
        op.drop_constraint(f"{table}_pkey", table, type_="primary")
        op.create_primary_key(f"{table}_pkey", table, ["id"])
