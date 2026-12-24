"""exercise types multi select

Revision ID: b84c1f60d3a7
Revises: f3a7c2918b04
Create Date: 2026-12-24 19:30:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = 'b84c1f60d3a7'
down_revision: str | Sequence[str] | None = 'f3a7c2918b04'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('habit_check_ins', sa.Column('exercise_types', sa.JSON(), nullable=True))
    bind = op.get_bind()
    # 历史单值运动类型迁移为单元素数组
    if bind.dialect.name == 'postgresql':
        bind.execute(sa.text(
            "UPDATE habit_check_ins SET exercise_types = json_build_array(exercise_type) "
            "WHERE exercise_type IS NOT NULL"
        ))
    else:
        rows = bind.execute(sa.text(
            "SELECT id, exercise_type FROM habit_check_ins WHERE exercise_type IS NOT NULL"
        )).fetchall()
        stmt = sa.text(
            "UPDATE habit_check_ins SET exercise_types = :value WHERE id = :id"
        ).bindparams(sa.bindparam('value', type_=sa.JSON()))
        for row in rows:
            bind.execute(stmt, {'value': [row.exercise_type], 'id': row.id})
    op.drop_column('habit_check_ins', 'exercise_type')


def downgrade() -> None:
    op.add_column('habit_check_ins', sa.Column('exercise_type', sa.String(length=64), nullable=True))
    bind = op.get_bind()
    if bind.dialect.name == 'postgresql':
        bind.execute(sa.text(
            "UPDATE habit_check_ins SET exercise_type = exercise_types ->> 0 "
            "WHERE exercise_types IS NOT NULL"
        ))
    else:
        rows = bind.execute(sa.text(
            "SELECT id, exercise_types FROM habit_check_ins WHERE exercise_types IS NOT NULL"
        )).fetchall()
        stmt = sa.text("UPDATE habit_check_ins SET exercise_type = :value WHERE id = :id")
        for row in rows:
            value = row.exercise_types
            if isinstance(value, str):
                import json
                value = json.loads(value)
            if isinstance(value, list) and value:
                bind.execute(stmt, {'value': str(value[0])[:64], 'id': row.id})
    op.drop_column('habit_check_ins', 'exercise_types')
