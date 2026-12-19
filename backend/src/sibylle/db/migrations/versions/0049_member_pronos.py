"""member_pronos: a prono whose answers are members of the newsroom (« Qui… ? »), those its
author picked: readers, journalists or the editor

Revision ID: 0049
Revises: 0048
Create Date: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0049"
down_revision: str | None = "0048"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint(op.f("ck_pronos_kind"), "pronos", type_="check")
    op.create_check_constraint(
        op.f("ck_pronos_kind"), "pronos", "kind IN ('choice', 'yes_no', 'number', 'date', 'member')"
    )
    op.add_column("prono_options", sa.Column("membership_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        op.f("fk_prono_options_membership_id_memberships"),
        "prono_options",
        "memberships",
        ["membership_id"],
        ["id"],
    )
    op.create_index(
        op.f("ix_prono_options_membership_id"), "prono_options", ["membership_id"], unique=False
    )


def downgrade() -> None:
    # Its pronos about people become plain choices between pseudos.
    op.drop_index(op.f("ix_prono_options_membership_id"), table_name="prono_options")
    op.drop_constraint(
        op.f("fk_prono_options_membership_id_memberships"), "prono_options", type_="foreignkey"
    )
    op.drop_column("prono_options", "membership_id")
    op.drop_constraint(op.f("ck_pronos_kind"), "pronos", type_="check")
    op.execute("UPDATE pronos SET kind = 'choice' WHERE kind = 'member'")
    op.create_check_constraint(
        op.f("ck_pronos_kind"), "pronos", "kind IN ('choice', 'yes_no', 'number', 'date')"
    )
