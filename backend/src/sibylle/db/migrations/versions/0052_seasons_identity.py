"""seasons_identity: the seasons' identity starts again after the largest id

Every minute, the worker inserted the current and the next season with ON CONFLICT DO NOTHING:
each try took a number from the identity, a SMALLINT, even though the season was there. It
reached 32767 and the season closure failed from then on, at its first statement; on
21 December 2026 autumn did not close. services/seasons.py now inserts a missing season only.

Revision ID: 0052
Revises: 0051
Create Date: 2026-12-21
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0052"
down_revision: str | None = "0051"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# The next season added takes the number after the largest one (tests/integration/
# test_season_close.py).
RESTART = """
    SELECT setval(pg_get_serial_sequence('seasons', 'id'), (SELECT max(id) FROM seasons))
"""


def upgrade() -> None:
    op.execute(RESTART)


def downgrade() -> None:
    # Nothing to undo: the numbers given away before are gone either way.
    pass
