"""season_end_coins: at the end of a season, the gold laurels engraved on the trophy become as many
coins, and a pop-up tells each member once

Revision ID: 0051
Revises: 0050
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0051"
down_revision: str | None = "0050"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_KINDS_BEFORE = "kind IN ('weekly', 'purchase', 'wheel', 'prono', 'reversal')"
_KINDS_AFTER = "kind IN ('weekly', 'purchase', 'wheel', 'prono', 'reversal', 'season')"

# The seasons already closed convert too, as the closure now does (services/seasons.py): for each
# member who keeps a balance and had laurels by then, the gold laurels engraved on their trophy, or
# for one who did not play, their green laurels at the end of the season (the ledger up to it: what
# was played since goes to the next seasons, and a closed season's bets pay in coins).
# tests/integration/test_season_close.py checks that it writes what a closure writes.
CONVERT_CLOSED = """
    INSERT INTO coin_entries (org_id, membership_id, kind, amount, gold, season_id, created_at)
    SELECT c.org_id, m.id, 'season', GREATEST(COALESCE(t.score, g.green), 0),
           COALESCE(t.score, g.green), c.season_id, c.closed_at
    FROM season_closures c
    JOIN seasons s ON s.id = c.season_id
    JOIN memberships m ON m.org_id = c.org_id AND m.status IN ('active', 'left')
    JOIN LATERAL (
        SELECT sum(l.amount) AS green
        FROM ledger_entries l
        JOIN seasons ls ON ls.id = l.season_id
        WHERE l.membership_id = m.id AND ls.starts_at <= s.starts_at
        HAVING count(*) > 0
    ) g ON true
    LEFT JOIN trophies t ON t.membership_id = m.id AND t.season_id = c.season_id
    ON CONFLICT (membership_id, season_id) DO NOTHING
"""
# The members' coins follow their new entries (the first of kind `season`).
ADD_COINS = """
    UPDATE memberships SET coins = memberships.coins + converted.total
    FROM (
        SELECT membership_id, sum(amount) AS total
        FROM coin_entries
        WHERE kind = 'season'
        GROUP BY membership_id
    ) converted
    WHERE memberships.id = converted.membership_id
"""


def upgrade() -> None:
    op.drop_constraint(op.f("ck_coin_entries_kind"), "coin_entries", type_="check")
    op.create_check_constraint(op.f("ck_coin_entries_kind"), "coin_entries", _KINDS_AFTER)
    op.add_column("coin_entries", sa.Column("season_id", sa.SmallInteger(), nullable=True))
    op.create_foreign_key(
        op.f("fk_coin_entries_season_id_seasons"), "coin_entries", "seasons", ["season_id"], ["id"]
    )
    op.create_check_constraint(
        op.f("ck_coin_entries_season_id"),
        "coin_entries",
        "(kind = 'season') = (season_id IS NOT NULL)",
    )
    op.create_check_constraint(
        op.f("ck_coin_entries_season_amount"), "coin_entries", "kind <> 'season' OR amount >= 0"
    )
    op.create_unique_constraint(
        op.f("uq_coin_entries_membership_id_season_id"),
        "coin_entries",
        ["membership_id", "season_id"],
    )
    op.add_column("memberships", sa.Column("season_seen_id", sa.SmallInteger(), nullable=True))
    op.create_foreign_key(
        op.f("fk_memberships_season_seen_id_seasons"),
        "memberships",
        "seasons",
        ["season_seen_id"],
        ["id"],
    )
    op.execute(CONVERT_CLOSED)
    op.execute(ADD_COINS)


def downgrade() -> None:
    op.drop_constraint(
        op.f("fk_memberships_season_seen_id_seasons"), "memberships", type_="foreignkey"
    )
    op.drop_column("memberships", "season_seen_id")
    op.drop_constraint(
        op.f("uq_coin_entries_membership_id_season_id"), "coin_entries", type_="unique"
    )
    op.drop_constraint(op.f("ck_coin_entries_season_amount"), "coin_entries", type_="check")
    op.drop_constraint(op.f("ck_coin_entries_season_id"), "coin_entries", type_="check")
    op.drop_constraint(
        op.f("fk_coin_entries_season_id_seasons"), "coin_entries", type_="foreignkey"
    )
    op.drop_column("coin_entries", "season_id")
    # The table is append-only: the coins of the seasons' ends stay, so that the members' coins
    # keep matching their entries; only new ones are refused.
    op.drop_constraint(op.f("ck_coin_entries_kind"), "coin_entries", type_="check")
    op.execute(
        f"ALTER TABLE coin_entries ADD CONSTRAINT ck_coin_entries_kind CHECK ({_KINDS_BEFORE})"
        " NOT VALID"
    )
