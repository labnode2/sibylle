"""notifications: « Nouvelle brève », for whoever switched it on

Revision ID: 0046
Revises: 0045
Create Date: 2026-12-18
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0046"
down_revision: str | None = "0045"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_BEFORE = (
    "type IN ('new_prono', 'closing_soon', 'result', 'designation_reminder', 'report',"
    " 'mention', 'discussion', 'wordle_reminder')"
)
_AFTER = (
    "type IN ('new_prono', 'closing_soon', 'result', 'designation_reminder', 'report',"
    " 'mention', 'discussion', 'wordle_reminder', 'new_brief')"
)


# Like the Wordle reminder's, a switch of the new briefs without a row is off
# (domain/notifications.py, OFF_BY_DEFAULT): the new type starts off, for everyone.
def upgrade() -> None:
    op.drop_constraint(op.f("ck_notification_prefs_type"), "notification_prefs", type_="check")
    op.create_check_constraint(op.f("ck_notification_prefs_type"), "notification_prefs", _AFTER)


def downgrade() -> None:
    op.execute("DELETE FROM notification_prefs WHERE type = 'new_brief'")
    op.execute("DELETE FROM notifications WHERE type = 'new_brief'")
    op.drop_constraint(op.f("ck_notification_prefs_type"), "notification_prefs", type_="check")
    op.create_check_constraint(op.f("ck_notification_prefs_type"), "notification_prefs", _BEFORE)
