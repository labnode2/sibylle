from datetime import UTC, date, datetime, timedelta

import pytest

from sibylle.domain.notifications import (
    ABOUT_A_PRONO,
    PUSH_TTL,
    NotificationType,
    allowed_push_endpoint,
    on_by_default,
    push_ttl,
    reminder_base,
    reminder_step,
    wordle_reminder_day,
)
from sibylle.domain.seasons import PARIS

pytestmark = pytest.mark.unit

BASE = datetime(2026, 11, 7, 18, 0, tzinfo=UTC)
DAY = timedelta(days=1)


@pytest.mark.parametrize(
    ("elapsed", "step"),
    [
        (-timedelta(minutes=1), None),
        (timedelta(0), 0),
        (DAY - timedelta(seconds=1), 0),
        (DAY, 1),
        (3 * DAY, 2),
        (7 * DAY - timedelta(seconds=1), 2),
        (7 * DAY, 3),
        (13 * DAY, 3),
        (14 * DAY, 4),
        (21 * DAY, 5),
    ],
)
def test_reminders_on_the_day_then_one_three_and_seven_days_later_then_weekly(
    elapsed: timedelta, step: int | None
) -> None:
    assert reminder_step(BASE, BASE + elapsed) == step


def test_the_schedule_starts_at_the_expected_result_or_the_day_after_the_closing() -> None:
    closes_at = BASE - 2 * DAY
    assert reminder_base(closes_at=closes_at, result_expected_at=BASE) == BASE
    assert reminder_base(closes_at=closes_at, result_expected_at=None) == closes_at + DAY
    assert reminder_base(closes_at=None, result_expected_at=None) is None


@pytest.mark.parametrize(
    ("endpoint", "allowed"),
    [
        ("https://fcm.googleapis.com/fcm/send/abc", True),
        ("https://updates.push.services.mozilla.com/wpush/v2/abc", True),
        ("https://web.push.apple.com/abc", True),
        ("https://wns2-par02p.notify.windows.com/w/?token=abc", True),
        ("http://fcm.googleapis.com/fcm/send/abc", False),
        ("https://localhost/abc", False),
        ("https://10.0.0.1/abc", False),
        ("https://evilgoogleapis.com/abc", False),
        ("https://fcm.googleapis.com:8443/abc", False),
        ("https://user@fcm.googleapis.com/abc", False),
        ("pas une adresse", False),
    ],
)
def test_push_endpoints_are_the_browsers_push_services(endpoint: str, allowed: bool) -> None:
    assert allowed_push_endpoint(endpoint) is allowed


def paris(day: int, hour: int, minute: int = 0, second: int = 0, month: int = 11) -> datetime:
    return datetime(2026, month, day, hour, minute, second, tzinfo=PARIS)


@pytest.mark.parametrize(
    ("now", "day"),
    [
        (paris(16, 0, 0), None),
        (paris(16, 17, 59, 59), None),
        (paris(16, 18), date(2026, 11, 16)),
        (paris(16, 23, 59, 59), date(2026, 11, 16)),
        # In UTC, 17:00 in winter, 16:00 in summer.
        (datetime(2026, 11, 16, 17, 0, tzinfo=UTC), date(2026, 11, 16)),
        (datetime(2026, 7, 16, 16, 30, tzinfo=UTC), date(2026, 7, 16)),
        (datetime(2026, 7, 16, 15, 59, tzinfo=UTC), None),
    ],
)
def test_the_wordle_reminder_is_due_from_six_pm_paris_until_midnight(
    now: datetime, day: date | None
) -> None:
    assert wordle_reminder_day(now) == day


def test_a_wordle_reminder_waits_for_a_device_that_is_off_until_midnight_only() -> None:
    assert push_ttl("wordle_reminder", paris(16, 18)) == timedelta(hours=6)
    assert push_ttl("wordle_reminder", paris(16, 23, 59, 30)) == timedelta(seconds=30)
    # The night Paris changes time comes after midnight: still 6 hours from 18:00.
    assert push_ttl("wordle_reminder", paris(24, 18, month=10)) == timedelta(hours=6)
    assert push_ttl("wordle_reminder", datetime(2027, 3, 27, 17, 0, tzinfo=UTC)) == timedelta(
        hours=6
    )
    for other in ABOUT_A_PRONO:
        assert push_ttl(other, paris(16, 18)) == PUSH_TTL == timedelta(hours=12)


def test_the_wordle_reminder_and_the_new_briefs_wait_to_be_switched_on() -> None:
    assert [type for type in NotificationType if not on_by_default(type)] == [
        "wordle_reminder",
        "new_brief",
    ]
    # Neither is about a prono: no bubble.
    assert NotificationType.WORDLE_REMINDER not in ABOUT_A_PRONO
    assert NotificationType.NEW_BRIEF not in ABOUT_A_PRONO
    assert len(ABOUT_A_PRONO) == len(NotificationType) - 2
