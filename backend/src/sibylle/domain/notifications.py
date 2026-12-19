"""Rules of the notifications (contracts/notifications.md, research.md J5)."""

from datetime import UTC, date, datetime, time, timedelta
from enum import StrEnum
from urllib.parse import urlsplit

from sibylle.domain.seasons import PARIS


class NotificationType(StrEnum):
    """The notifications a member chooses, type by type and channel by channel."""

    NEW_PRONO = "new_prono"
    CLOSING_SOON = "closing_soon"
    RESULT = "result"
    DESIGNATION_REMINDER = "designation_reminder"
    # For whoever handles the reports (Action.HANDLE_REPORTS): a member just flagged a prono.
    REPORT = "report"
    # In a prono's discussion: a message tags the member, or comes after the ones they wrote or
    # were tagged in.
    MENTION = "mention"
    DISCUSSION = "discussion"
    # At 18:00 (Paris), for a member whose Wordle of the day is not over yet, in each of their
    # newsrooms. About no prono.
    WORDLE_REMINDER = "wordle_reminder"
    # A brief just published in the newsroom, for whoever switched it on. About no prono either.
    NEW_BRIEF = "new_brief"


class Channel(StrEnum):
    PUSH = "push"
    EMAIL = "email"


# The types about a prono: the app counts them in its bubbles, which lead to the prono. The
# Wordle reminder and the new briefs only leave by push and e-mail.
ABOUT_A_PRONO = tuple(
    type
    for type in NotificationType
    if type not in (NotificationType.WORDLE_REMINDER, NotificationType.NEW_BRIEF)
)
# The switches that stay off until the member turns them on (both channels); every other one is
# on until switched off. A reminder a day is too much to send unasked, and the briefs are news
# one asks for.
OFF_BY_DEFAULT = frozenset({NotificationType.WORDLE_REMINDER, NotificationType.NEW_BRIEF})


def on_by_default(type: str) -> bool:
    return type not in OFF_BY_DEFAULT


# « Ferme dans 2 h » : sent once the closing is this close.
CLOSING_SOON = timedelta(hours=2)
# How long a push message waits for a device that is off.
PUSH_TTL = timedelta(hours=12)
# « Wordle pas encore fait » : due from this time (Paris) until midnight, when the word changes.
WORDLE_REMINDER_AT = time(18, 0)
# Reminders after the first one: one, three and seven days later, then every week.
_FIRST_REMINDERS = (timedelta(days=1), timedelta(days=3), timedelta(days=7))

# The browsers' push services; the worker posts to nothing else (a member chooses the endpoint).
PUSH_SERVICES = (
    "fcm.googleapis.com",  # Chrome, Edge on Android, Samsung Internet, Opera
    ".push.services.mozilla.com",  # Firefox
    ".push.apple.com",  # Safari, iOS 16.4 and later
    ".notify.windows.com",  # Edge on Windows
)


def reminder_base(
    *, closes_at: datetime | None, result_expected_at: datetime | None
) -> datetime | None:
    """When the first designation reminder is due: the expected result date, or else the day
    after the closing. An open-ended prono without an expected date is never reminded."""
    if result_expected_at is not None:
        return result_expected_at
    if closes_at is not None:
        return closes_at + timedelta(days=1)
    return None


def reminder_step(base: datetime, now: datetime) -> int | None:
    """The latest reminder due at `now` (0 on the day, 1, 2 and 3 at D+1, D+3 and D+7, then one
    more each week), or None before the first."""
    if now < base:
        return None
    elapsed = now - base
    for step, offset in enumerate(_FIRST_REMINDERS):
        if elapsed < offset:
            return step
    return len(_FIRST_REMINDERS) - 1 + elapsed.days // 7


def wordle_reminder_day(now: datetime) -> date | None:
    """The day (Paris) whose Wordle reminder is due at `now`: today from 18:00 until midnight,
    None before 18:00."""
    local = now.astimezone(PARIS)
    return local.date() if local.time() >= WORDLE_REMINDER_AT else None


def _midnight_after(day: date) -> datetime:
    """The end of `day` in Paris, as a UTC instant: subtracting two times of Paris would hide
    the hour gained or lost when it changes time."""
    after = day + timedelta(days=1)
    return datetime(after.year, after.month, after.day, tzinfo=PARIS).astimezone(UTC)


def push_ttl(type: str, now: datetime) -> timedelta:
    """How long the push service keeps a message for a device that is off: 12 hours, but a
    Wordle reminder only until midnight (Paris), when the word it is about changes."""
    if type != NotificationType.WORDLE_REMINDER:
        return PUSH_TTL
    left = _midnight_after(now.astimezone(PARIS).date()) - now.astimezone(UTC)
    return min(max(left, timedelta(0)), PUSH_TTL)


def allowed_push_endpoint(endpoint: str) -> bool:
    try:
        parts = urlsplit(endpoint)
        port = parts.port
    except ValueError:
        return False
    host = parts.hostname or ""
    return (
        parts.scheme == "https"
        and port is None
        and "@" not in parts.netloc
        and any(host == s or (s.startswith(".") and host.endswith(s)) for s in PUSH_SERVICES)
    )
