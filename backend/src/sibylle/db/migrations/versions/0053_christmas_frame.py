"""collection: the Christmas frame, and secret codes that expire

Revision ID: 0053
Revises: 0052
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

from sibylle.db.base import new_id

revision: str = "0053"
down_revision: str | None = "0052"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Never sold: only a secret code gives it. The code itself is added on the server with
# `sibylle secret-code add`, never here. After the other frames.
KEY = "frame-christmas"


def upgrade() -> None:
    op.add_column(
        "secret_codes", sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True)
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
                "kind": "frame",
                "key": KEY,
                "name_key": f"catalog.{KEY}",
                "price": None,
                "season": None,
                "data": {"style": "christmas", "index": 4},
                "active": True,
            }
        ],
    )


def downgrade() -> None:
    # What refers to the frame goes with it; a showcase keeps a dangling reference, which the
    # press card already skips.
    item = "SELECT id FROM catalog_items WHERE key = :key"
    for statement in (
        f"UPDATE memberships SET avatar_frame_item_id = NULL WHERE avatar_frame_item_id IN ({item})",
        "DELETE FROM secret_code_redemptions WHERE secret_code_id IN"
        f" (SELECT id FROM secret_codes WHERE item_id IN ({item}))",
        f"DELETE FROM secret_codes WHERE item_id IN ({item})",
        f"DELETE FROM owned_items WHERE item_id IN ({item})",
        "DELETE FROM catalog_items WHERE key = :key",
    ):
        op.execute(sa.text(statement).bindparams(key=KEY))
    op.drop_column("secret_codes", "expires_at")
