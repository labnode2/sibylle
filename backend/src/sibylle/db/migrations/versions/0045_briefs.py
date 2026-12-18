"""briefs: the newsroom's short articles; pronos.published_at, their place on la une among them

Revision ID: 0045
Revises: 0044
Create Date: 2026-12-18
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0045"
down_revision: str | None = "0044"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "briefs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("org_id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("subtitle", sa.Text(), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("image_id", sa.Uuid(), nullable=True),
        sa.Column("layout", sa.Text(), server_default="top", nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "char_length(title) BETWEEN 3 AND 120", name=op.f("ck_briefs_title_length")
        ),
        sa.CheckConstraint("char_length(subtitle) <= 200", name=op.f("ck_briefs_subtitle_length")),
        sa.CheckConstraint(
            "char_length(description) <= 2000", name=op.f("ck_briefs_description_length")
        ),
        sa.CheckConstraint("layout IN ('top', 'side', 'cover')", name=op.f("ck_briefs_layout")),
        sa.ForeignKeyConstraint(
            ["org_id"], ["organisations.id"], name=op.f("fk_briefs_org_id_organisations")
        ),
        sa.ForeignKeyConstraint(
            ["image_id"], ["uploads.id"], name=op.f("fk_briefs_image_id_uploads")
        ),
        sa.ForeignKeyConstraint(
            ["created_by"], ["memberships.id"], name=op.f("fk_briefs_created_by_memberships")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_briefs")),
    )
    op.create_index(
        "ix_briefs_org_id_published_at", "briefs", ["org_id", "published_at"], unique=False
    )

    op.add_column("pronos", sa.Column("published_at", sa.DateTime(timezone=True), nullable=True))
    # The pronos already published: when they opened at their time, else when a journalist
    # validated them, else when they were written (published at once).
    op.execute(
        """
        UPDATE pronos p SET published_at = COALESCE(
            (SELECT min(e.created_at) FROM prono_events e
              WHERE e.prono_id = p.id AND e.kind = 'opened'),
            (SELECT min(e.created_at) FROM prono_events e
              WHERE e.prono_id = p.id AND e.kind = 'validated'),
            p.created_at
        )
        WHERE p.state NOT IN ('proposed', 'rejected', 'scheduled')
        """
    )


def downgrade() -> None:
    op.drop_column("pronos", "published_at")
    op.drop_index("ix_briefs_org_id_published_at", table_name="briefs")
    op.drop_table("briefs")
