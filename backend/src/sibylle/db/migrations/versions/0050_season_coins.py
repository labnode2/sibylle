"""season_coins: once a newsroom closes a season, its bets no longer move laurels; what they
bring afterwards (a gain, a stake given back, a correction) comes in coins

Revision ID: 0050
Revises: 0049
Create Date: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0050"
down_revision: str | None = "0049"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_COINS_BEFORE = "kind IN ('weekly', 'purchase', 'wheel')"
_COINS_AFTER = "kind IN ('weekly', 'purchase', 'wheel', 'prono', 'reversal')"
_SETTLEMENT = "(kind IN ('prono', 'reversal')) = (settlement_id IS NOT NULL)"


def _check(table: str, name: str, condition: str) -> None:
    op.drop_constraint(op.f(f"ck_{table}_{name}"), table, type_="check")
    op.create_check_constraint(op.f(f"ck_{table}_{name}"), table, condition)


def upgrade() -> None:
    op.add_column(
        "bets", sa.Column("in_coins", sa.Boolean(), server_default=sa.text("false"), nullable=False)
    )
    _check("coin_entries", "kind", _COINS_AFTER)
    op.add_column("coin_entries", sa.Column("prono_id", sa.Uuid(), nullable=True))
    op.add_column("coin_entries", sa.Column("bet_id", sa.Uuid(), nullable=True))
    op.add_column("coin_entries", sa.Column("settlement_id", sa.Uuid(), nullable=True))
    op.add_column("coin_entries", sa.Column("laurel_kind", sa.Text(), nullable=True))
    for column, table in (
        ("prono_id", "pronos"),
        ("bet_id", "bets"),
        ("settlement_id", "settlements"),
    ):
        op.create_foreign_key(
            op.f(f"fk_coin_entries_{column}_{table}"), "coin_entries", table, [column], ["id"]
        )
    op.create_check_constraint(op.f("ck_coin_entries_settlement"), "coin_entries", _SETTLEMENT)
    op.create_index(
        op.f("ix_coin_entries_settlement_id"), "coin_entries", ["settlement_id"], unique=False
    )
    # A bet still waiting in a season already closed pays in coins too, like those the next
    # closures will leave waiting.
    op.execute(
        """
        UPDATE bets SET in_coins = true
        FROM memberships m, season_closures c, seasons s
        WHERE m.id = bets.membership_id
          AND c.org_id = m.org_id
          AND s.id = c.season_id
          AND bets.placed_at >= s.starts_at
          AND bets.placed_at < s.ends_at
          AND bets.outcome = 'pending'
        """
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_coin_entries_settlement_id"), table_name="coin_entries")
    op.drop_constraint(op.f("ck_coin_entries_settlement"), "coin_entries", type_="check")
    for column, table in (
        ("prono_id", "pronos"),
        ("bet_id", "bets"),
        ("settlement_id", "settlements"),
    ):
        op.drop_constraint(
            op.f(f"fk_coin_entries_{column}_{table}"), "coin_entries", type_="foreignkey"
        )
    op.drop_column("coin_entries", "laurel_kind")
    op.drop_column("coin_entries", "settlement_id")
    op.drop_column("coin_entries", "bet_id")
    op.drop_column("coin_entries", "prono_id")
    # The table is append-only: the coins already paid by pronos stay, so that the members'
    # coins keep matching their entries; only new ones are refused.
    op.drop_constraint(op.f("ck_coin_entries_kind"), "coin_entries", type_="check")
    op.execute(
        f"ALTER TABLE coin_entries ADD CONSTRAINT ck_coin_entries_kind CHECK ({_COINS_BEFORE})"
        " NOT VALID"
    )
    op.drop_column("bets", "in_coins")
