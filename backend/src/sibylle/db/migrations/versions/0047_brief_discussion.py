"""messages.brief_id: a brief has its discussion, as a prono does

Revision ID: 0047
Revises: 0046
Create Date: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0047"
down_revision: str | None = "0046"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column("messages", "prono_id", existing_type=sa.Uuid(), nullable=True)
    op.add_column("messages", sa.Column("brief_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        op.f("fk_messages_brief_id_briefs"),
        "messages",
        "briefs",
        ["brief_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_check_constraint(
        op.f("ck_messages_one_thread"), "messages", "num_nonnulls(prono_id, brief_id) = 1"
    )
    op.create_index("ix_messages_brief_id_id", "messages", ["brief_id", "id"], unique=False)


def downgrade() -> None:
    # The briefs' discussions go, their likes with them, and the notifications about them.
    op.execute("DELETE FROM notifications WHERE payload ? 'brief_id'")
    op.execute("DELETE FROM messages WHERE brief_id IS NOT NULL")
    op.drop_index("ix_messages_brief_id_id", table_name="messages")
    op.drop_constraint(op.f("ck_messages_one_thread"), "messages", type_="check")
    op.drop_constraint(op.f("fk_messages_brief_id_briefs"), "messages", type_="foreignkey")
    op.drop_column("messages", "brief_id")
    op.alter_column("messages", "prono_id", existing_type=sa.Uuid(), nullable=False)
