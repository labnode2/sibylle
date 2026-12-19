"""reactions: any emoji (kind → emoji, the five pixel-art reactions become plain emojis), under a
prono or under a brief

Revision ID: 0048
Revises: 0047
Create Date: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0048"
down_revision: str | None = "0047"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Each reaction already given becomes the plain emoji of its drawing (research.md J21), one for
# one, so no member ends up with the same emoji twice on a prono.
EMOJIS = {
    "jackpot": "🎰",
    "yes": "💪",
    "enfin": "🙌",
    "serieux": "🤨",
    "malaise": "😬",
}


def _cases(renamed: dict[str, str]) -> str:
    return " ".join(f"WHEN '{old}' THEN '{new}'" for old, new in renamed.items())


def upgrade() -> None:
    op.drop_constraint(op.f("ck_reactions_kind"), "reactions", type_="check")
    op.execute(f"UPDATE reactions SET kind = CASE kind {_cases(EMOJIS)} END")
    op.alter_column("reactions", "kind", new_column_name="emoji")
    op.create_check_constraint(
        op.f("ck_reactions_emoji"), "reactions", "char_length(emoji) BETWEEN 1 AND 32"
    )
    # An id of its own, since the prono is no longer always there to key it.
    op.add_column("reactions", sa.Column("id", sa.Uuid(), nullable=True))
    op.execute("UPDATE reactions SET id = gen_random_uuid()")
    op.alter_column("reactions", "id", existing_type=sa.Uuid(), nullable=False)
    op.drop_constraint(op.f("pk_reactions"), "reactions", type_="primary")
    op.create_primary_key(op.f("pk_reactions"), "reactions", ["id"])
    op.create_unique_constraint(
        op.f("uq_reactions_prono_id_membership_id_emoji"),
        "reactions",
        ["prono_id", "membership_id", "emoji"],
    )
    # Under a brief too, which takes its reactions with it.
    op.alter_column("reactions", "prono_id", existing_type=sa.Uuid(), nullable=True)
    op.add_column("reactions", sa.Column("brief_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        op.f("fk_reactions_brief_id_briefs"),
        "reactions",
        "briefs",
        ["brief_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_unique_constraint(
        op.f("uq_reactions_brief_id_membership_id_emoji"),
        "reactions",
        ["brief_id", "membership_id", "emoji"],
    )
    op.create_check_constraint(
        op.f("ck_reactions_one_subject"), "reactions", "num_nonnulls(prono_id, brief_id) = 1"
    )


def downgrade() -> None:
    # The briefs' reactions go; so do the emojis other than the five, which had no place before.
    op.execute("DELETE FROM reactions WHERE brief_id IS NOT NULL")
    op.drop_constraint(op.f("ck_reactions_one_subject"), "reactions", type_="check")
    op.drop_constraint(
        op.f("uq_reactions_brief_id_membership_id_emoji"), "reactions", type_="unique"
    )
    op.drop_constraint(op.f("fk_reactions_brief_id_briefs"), "reactions", type_="foreignkey")
    op.drop_column("reactions", "brief_id")
    op.alter_column("reactions", "prono_id", existing_type=sa.Uuid(), nullable=False)
    op.drop_constraint(
        op.f("uq_reactions_prono_id_membership_id_emoji"), "reactions", type_="unique"
    )
    op.drop_constraint(op.f("pk_reactions"), "reactions", type_="primary")
    op.drop_column("reactions", "id")
    op.create_primary_key(op.f("pk_reactions"), "reactions", ["prono_id", "membership_id", "emoji"])

    op.drop_constraint(op.f("ck_reactions_emoji"), "reactions", type_="check")
    kinds = {emoji: kind for kind, emoji in EMOJIS.items()}
    emojis = ", ".join(f"'{emoji}'" for emoji in kinds)
    op.execute(f"DELETE FROM reactions WHERE emoji NOT IN ({emojis})")
    op.execute(f"UPDATE reactions SET emoji = CASE emoji {_cases(kinds)} END")
    op.alter_column("reactions", "emoji", new_column_name="kind")
    kinds_in = ", ".join(f"'{kind}'" for kind in EMOJIS)
    op.create_check_constraint(op.f("ck_reactions_kind"), "reactions", f"kind IN ({kinds_in})")
