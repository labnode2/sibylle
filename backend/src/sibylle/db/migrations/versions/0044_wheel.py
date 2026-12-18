"""la roue de la fortune: spins, coupons, the members' spins kept and Wordle doubles, the
paparazzi flash animation of the Scoop

Revision ID: 0044
Revises: 0043
Create Date: 2026-12-18
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

from sibylle.db.base import new_id

revision: str = "0044"
down_revision: str | None = "0043"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_LEDGER_BEFORE = (
    "kind IN ('starting_balance', 'stake', 'base_gain', 'early_bird', 'pot_share', 'stake_lost',"
    " 'refund', 'reversal', 'purchase', 'minigame', 'adjustment', 'season_reset',"
    " 'pixel_author_bonus', 'pixel_author_find')"
)
_LEDGER_AFTER = _LEDGER_BEFORE[:-1] + ", 'wheel')"
_COINS_BEFORE = "kind IN ('weekly', 'purchase')"
_COINS_AFTER = "kind IN ('weekly', 'purchase', 'wheel')"
_SOURCE_BEFORE = "source IN ('purchase', 'secret_code')"
_SOURCE_AFTER = "source IN ('purchase', 'secret_code', 'wheel')"

# Never sold: only the Scoop gives it. After the other animations.
PAPARAZZI = "animation-paparazzi"


def _check(table: str, name: str, condition: str) -> None:
    op.drop_constraint(op.f(f"ck_{table}_{name}"), table, type_="check")
    op.create_check_constraint(op.f(f"ck_{table}_{name}"), table, condition)


def upgrade() -> None:
    _check("ledger_entries", "kind", _LEDGER_AFTER)
    _check("coin_entries", "kind", _COINS_AFTER)
    _check("owned_items", "source", _SOURCE_AFTER)

    op.add_column(
        "memberships", sa.Column("wheel_spins", sa.Integer(), server_default="0", nullable=False)
    )
    op.add_column(
        "memberships", sa.Column("wordle_doubles", sa.Integer(), server_default="0", nullable=False)
    )
    op.create_check_constraint(
        op.f("ck_memberships_wheel_spins"), "memberships", "wheel_spins >= 0"
    )
    op.create_check_constraint(
        op.f("ck_memberships_wordle_doubles"), "memberships", "wordle_doubles >= 0"
    )
    op.add_column(
        "wordle_games",
        sa.Column("doubled", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )

    op.create_table(
        "wheel_spins",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("org_id", sa.Uuid(), nullable=False),
        sa.Column("membership_id", sa.Uuid(), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("free", sa.Boolean(), nullable=False),
        sa.Column("sector", sa.SmallInteger(), nullable=False),
        sa.Column("slice", sa.Text(), nullable=False),
        sa.Column("prize", sa.Text(), nullable=True),
        sa.Column("scoop_number", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "slice IN ('laurel', 'respin', 'wordle_double', 'headline', 'coins', 'color_coupon',"
            " 'chest')",
            name=op.f("ck_wheel_spins_slice"),
        ),
        sa.CheckConstraint(
            "prize IN ('volley', 'frame_coupon', 'animation_coupon', 'scoop')",
            name=op.f("ck_wheel_spins_prize"),
        ),
        sa.CheckConstraint(
            "(slice = 'chest') = (prize IS NOT NULL)", name=op.f("ck_wheel_spins_chest_prize")
        ),
        sa.CheckConstraint(
            "(prize = 'scoop') = (scoop_number IS NOT NULL)",
            name=op.f("ck_wheel_spins_scoop_number"),
        ),
        sa.ForeignKeyConstraint(
            ["membership_id"],
            ["memberships.id"],
            name=op.f("fk_wheel_spins_membership_id_memberships"),
        ),
        sa.ForeignKeyConstraint(
            ["org_id"], ["organisations.id"], name=op.f("fk_wheel_spins_org_id_organisations")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_wheel_spins")),
    )
    op.create_index(
        "uq_wheel_spins_membership_id_day_free",
        "wheel_spins",
        ["membership_id", "day"],
        unique=True,
        postgresql_where=sa.text("free"),
    )
    op.create_index(
        "uq_wheel_spins_org_id_scoop_number",
        "wheel_spins",
        ["org_id", "scoop_number"],
        unique=True,
        postgresql_where=sa.text("scoop_number IS NOT NULL"),
    )
    op.create_index(
        "ix_wheel_spins_membership_id_created_at", "wheel_spins", ["membership_id", "created_at"]
    )
    op.create_index(
        "ix_wheel_spins_org_id_slice_prize", "wheel_spins", ["org_id", "slice", "prize"]
    )

    op.create_table(
        "wheel_coupons",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("org_id", sa.Uuid(), nullable=False),
        sa.Column("membership_id", sa.Uuid(), nullable=False),
        sa.Column("spin_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("discount_pct", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("used_item_id", sa.Uuid(), nullable=True),
        sa.CheckConstraint(
            "kind IN ('animation', 'color', 'frame')", name=op.f("ck_wheel_coupons_kind")
        ),
        sa.CheckConstraint(
            "discount_pct BETWEEN 1 AND 99", name=op.f("ck_wheel_coupons_discount_pct")
        ),
        sa.CheckConstraint(
            "(used_at IS NULL) = (used_item_id IS NULL)", name=op.f("ck_wheel_coupons_used")
        ),
        sa.ForeignKeyConstraint(
            ["membership_id"],
            ["memberships.id"],
            name=op.f("fk_wheel_coupons_membership_id_memberships"),
        ),
        sa.ForeignKeyConstraint(
            ["org_id"], ["organisations.id"], name=op.f("fk_wheel_coupons_org_id_organisations")
        ),
        sa.ForeignKeyConstraint(
            ["spin_id"], ["wheel_spins.id"], name=op.f("fk_wheel_coupons_spin_id_wheel_spins")
        ),
        sa.ForeignKeyConstraint(
            ["used_item_id"],
            ["catalog_items.id"],
            name=op.f("fk_wheel_coupons_used_item_id_catalog_items"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_wheel_coupons")),
    )
    op.create_index(
        "ix_wheel_coupons_membership_id_unused",
        "wheel_coupons",
        ["membership_id"],
        postgresql_where=sa.text("used_at IS NULL"),
    )

    catalog = sa.table(
        "catalog_items",
        sa.column("id", sa.Uuid()),
        sa.column("kind", sa.Text()),
        sa.column("key", sa.Text()),
        sa.column("name_key", sa.Text()),
        sa.column("price", sa.Integer()),
        sa.column("season", sa.Text()),
        sa.column("data", postgresql.JSONB()),
        sa.column("active", sa.Boolean()),
    )
    op.bulk_insert(
        catalog,
        [
            {
                "id": new_id(),
                "kind": "animation",
                "key": PAPARAZZI,
                "name_key": f"catalog.{PAPARAZZI}",
                "price": None,
                "season": None,
                "data": {"style": "paparazzi", "index": 4},
                "active": True,
            }
        ],
    )


def downgrade() -> None:
    items = "SELECT id FROM catalog_items WHERE key = :key"
    for statement in (
        f"UPDATE memberships SET avatar_animation_item_id = NULL"
        f" WHERE avatar_animation_item_id IN ({items})",
        f"DELETE FROM owned_items WHERE item_id IN ({items})",
        "DELETE FROM catalog_items WHERE key = :key",
    ):
        op.execute(sa.text(statement).bindparams(key=PAPARAZZI))
    op.drop_index("ix_wheel_coupons_membership_id_unused", table_name="wheel_coupons")
    op.drop_table("wheel_coupons")
    op.drop_index("ix_wheel_spins_org_id_slice_prize", table_name="wheel_spins")
    op.drop_index("ix_wheel_spins_membership_id_created_at", table_name="wheel_spins")
    op.drop_index("uq_wheel_spins_org_id_scoop_number", table_name="wheel_spins")
    op.drop_index("uq_wheel_spins_membership_id_day_free", table_name="wheel_spins")
    op.drop_table("wheel_spins")
    op.drop_column("wordle_games", "doubled")
    op.drop_constraint(op.f("ck_memberships_wordle_doubles"), "memberships", type_="check")
    op.drop_constraint(op.f("ck_memberships_wheel_spins"), "memberships", type_="check")
    op.drop_column("memberships", "wordle_doubles")
    op.drop_column("memberships", "wheel_spins")
    op.execute("DELETE FROM ledger_entries WHERE kind = 'wheel'")
    op.execute("DELETE FROM coin_entries WHERE kind = 'wheel'")
    _check("owned_items", "source", _SOURCE_BEFORE)
    _check("coin_entries", "kind", _COINS_BEFORE)
    _check("ledger_entries", "kind", _LEDGER_BEFORE)
