"""briefs: drafts, and briefs published later

Revision ID: 0054
Revises: 0053
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0054"
down_revision: str | None = "0053"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # The briefs already written are all published.
    op.add_column(
        "briefs", sa.Column("state", sa.Text(), server_default="published", nullable=False)
    )
    op.add_column("briefs", sa.Column("publish_at", sa.DateTime(timezone=True), nullable=True))
    op.alter_column("briefs", "published_at", nullable=True)
    op.create_check_constraint(
        op.f("ck_briefs_state"), "briefs", "state IN ('draft', 'scheduled', 'published')"
    )
    op.create_check_constraint(
        op.f("ck_briefs_publish_at"), "briefs", "(state = 'scheduled') = (publish_at IS NOT NULL)"
    )
    op.create_check_constraint(
        op.f("ck_briefs_published_at"),
        "briefs",
        "(state = 'published') = (published_at IS NOT NULL)",
    )


def downgrade() -> None:
    # Never published: they must not come out by losing their state.
    op.execute("DELETE FROM briefs WHERE state <> 'published'")
    op.drop_constraint(op.f("ck_briefs_published_at"), "briefs", type_="check")
    op.drop_constraint(op.f("ck_briefs_publish_at"), "briefs", type_="check")
    op.drop_constraint(op.f("ck_briefs_state"), "briefs", type_="check")
    op.alter_column("briefs", "published_at", nullable=False)
    op.drop_column("briefs", "publish_at")
    op.drop_column("briefs", "state")
