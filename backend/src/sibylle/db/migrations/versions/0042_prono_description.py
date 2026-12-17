"""pronos: an optional description under the question

Revision ID: 0042
Revises: 0041
Create Date: 2026-12-17
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0042"
down_revision: str | None = "0041"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("pronos", sa.Column("description", sa.Text(), nullable=True))
    op.create_check_constraint(
        op.f("ck_pronos_description_length"), "pronos", "char_length(description) <= 1000"
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_pronos_description_length"), "pronos", type_="check")
    op.drop_column("pronos", "description")
