"""exercise check-in fields

Revision ID: f3a7c2918b04
Revises: eec609845028
Create Date: 2026-12-24 19:10:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = 'f3a7c2918b04'
down_revision: str | Sequence[str] | None = 'eec609845028'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('habit_check_ins', sa.Column('exercise_type', sa.String(length=64), nullable=True))
    op.add_column('habit_check_ins', sa.Column('exercise_minutes', sa.Integer(), nullable=True))
    op.add_column('habit_check_ins', sa.Column('after_exercise_weight_kg', sa.Double(), nullable=True))


def downgrade() -> None:
    op.drop_column('habit_check_ins', 'after_exercise_weight_kg')
    op.drop_column('habit_check_ins', 'exercise_minutes')
    op.drop_column('habit_check_ins', 'exercise_type')
