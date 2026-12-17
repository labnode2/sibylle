"""pixel_puzzles: an optional description, the author's caption under the drawing

Revision ID: 0043
Revises: 0042
Create Date: 2026-12-17
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0043"
down_revision: str | None = "0042"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("pixel_puzzles", sa.Column("description", sa.Text(), nullable=True))
    op.create_check_constraint(
        op.f("ck_pixel_puzzles_description_length"),
        "pixel_puzzles",
        "char_length(description) <= 280",
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_pixel_puzzles_description_length"), "pixel_puzzles", type_="check")
    op.drop_column("pixel_puzzles", "description")
