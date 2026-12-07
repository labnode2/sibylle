"""pixel_puzzles: when the drawing after a finished one may start

Revision ID: 0041
Revises: 0040
Create Date: 2026-12-05
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0041"
down_revision: str | None = "0040"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# The drawings already finished keep the rule they ended under: the next one starts at the first
# 12:00 (Paris) at least 4 hours after the end, whatever ended it.
_NEXT_START = """
UPDATE pixel_puzzles AS p SET next_start_at = (
    t.rested::date + time '12:00'
    + CASE WHEN t.rested::time > time '12:00' THEN interval '1 day' ELSE interval '0' END
) AT TIME ZONE 'Europe/Paris'
FROM (
    SELECT id, (finished_at + interval '4 hours') AT TIME ZONE 'Europe/Paris' AS rested
    FROM pixel_puzzles
) AS t
WHERE t.id = p.id AND p.state = 'finished'
"""


def upgrade() -> None:
    op.add_column("pixel_puzzles", sa.Column("next_start_at", sa.DateTime(timezone=True)))
    op.execute(_NEXT_START)
    op.create_check_constraint(
        op.f("ck_pixel_puzzles_finished_next"),
        "pixel_puzzles",
        "state <> 'finished' OR next_start_at IS NOT NULL",
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_pixel_puzzles_finished_next"), "pixel_puzzles", type_="check")
    op.drop_column("pixel_puzzles", "next_start_at")
