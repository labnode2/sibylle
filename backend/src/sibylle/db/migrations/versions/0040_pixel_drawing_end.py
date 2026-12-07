"""pixel_puzzles: the drawing's effective end, the rule of the half and the anchor of its pixels

Revision ID: 0040
Revises: 0039
Create Date: 2026-12-04
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

from sibylle import clock

revision: str = "0040"
down_revision: str | None = "0039"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_ENDS = ("ends_at", "round_ends_at", "rush_ends_at", "reveal_anchor_at")

# The drawing in play keeps the pixels the screens show now, those of the old rule (in proportion
# to the time gone over seven days from its opening): from there they go in a line to its new end,
# 08:00 (Paris) seven days after the day it started, but no sooner than an hour from now. "Now" is
# the app's clock, as for every instant of the game (the simulated one in development).
_ANCHOR = """
UPDATE pixel_puzzles AS p SET
    reveal_anchor_at = CAST(:now AS timestamptz),
    reveal_anchor_count = least(
        t.total,
        greatest(
            p.revealed_count,
            ceil(t.total * extract(epoch FROM CAST(:now AS timestamptz) - p.started_at) / 604800)
        )::int
    ),
    round_ends_at = greatest(
        ((p.started_at AT TIME ZONE 'Europe/Paris')::date + 7 + time '08:00')
            AT TIME ZONE 'Europe/Paris',
        CAST(:now AS timestamptz) + interval '1 hour'
    )
FROM (
    SELECT id, ((drawing->>'size')::int) * ((drawing->>'size')::int) AS total FROM pixel_puzzles
) AS t
WHERE t.id = p.id AND p.state = 'active'
"""


def upgrade() -> None:
    for name in _ENDS:
        op.add_column("pixel_puzzles", sa.Column(name, sa.DateTime(timezone=True)))
    op.add_column(
        "pixel_puzzles",
        sa.Column("reveal_anchor_count", sa.Integer(), server_default="0", nullable=False),
    )
    op.get_bind().execute(sa.text(_ANCHOR), {"now": clock.now()})
    # No rule of the half yet: the effective end is the round's, until the worker's next minute
    # looks at the weeks to come and at who found.
    op.execute(
        "UPDATE pixel_puzzles SET ends_at = round_ends_at, revealed_count = reveal_anchor_count"
        " WHERE state = 'active'"
    )
    op.create_check_constraint(
        op.f("ck_pixel_puzzles_active_end"),
        "pixel_puzzles",
        "state <> 'active' OR (ends_at IS NOT NULL AND round_ends_at IS NOT NULL"
        " AND reveal_anchor_at IS NOT NULL)",
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_pixel_puzzles_active_end"), "pixel_puzzles", type_="check")
    op.drop_column("pixel_puzzles", "reveal_anchor_count")
    for name in reversed(_ENDS):
        op.drop_column("pixel_puzzles", name)
