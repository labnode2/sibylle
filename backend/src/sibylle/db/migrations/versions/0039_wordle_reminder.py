"""notifications: « Wordle pas encore fait », at 18:00 for whoever switched it on

Revision ID: 0039
Revises: 0038
Create Date: 2026-11-29
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0039"
down_revision: str | None = "0038"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_BEFORE = (
    "type IN ('new_prono', 'closing_soon', 'result', 'designation_reminder', 'report',"
    " 'mention', 'discussion')"
)
_AFTER = (
    "type IN ('new_prono', 'closing_soon', 'result', 'designation_reminder', 'report',"
    " 'mention', 'discussion', 'wordle_reminder')"
)


# Unlike the other types, a switch of the Wordle reminder without a row is off
# (domain/notifications.py, OFF_BY_DEFAULT): the new type starts off, for everyone.
def upgrade() -> None:
    op.drop_constraint(op.f("ck_notification_prefs_type"), "notification_prefs", type_="check")
    op.create_check_constraint(op.f("ck_notification_prefs_type"), "notification_prefs", _AFTER)


def downgrade() -> None:
    op.execute("DELETE FROM notification_prefs WHERE type = 'wordle_reminder'")
    op.execute("DELETE FROM notifications WHERE type = 'wordle_reminder'")
    op.drop_constraint(op.f("ck_notification_prefs_type"), "notification_prefs", type_="check")
    op.create_check_constraint(op.f("ck_notification_prefs_type"), "notification_prefs", _BEFORE)
