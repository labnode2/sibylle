"""The life of a brief: a draft, a time to come out, then published for good."""

from datetime import UTC, datetime, timedelta

import pytest

from sibylle.domain.briefs import InvalidTime, InvalidTransition, State, plan

NOW = datetime(2026, 12, 24, 9, 0, tzinfo=UTC)
LATER = NOW + timedelta(hours=3)


@pytest.mark.parametrize("current", [None, State.DRAFT, State.SCHEDULED])
def test_a_brief_not_published_yet_goes_anywhere(current: State | None) -> None:
    assert plan(current, State.SCHEDULED, LATER, NOW) == LATER
    # Only a scheduled one keeps a time.
    assert plan(current, State.DRAFT, LATER, NOW) is None
    assert plan(current, State.PUBLISHED, LATER, NOW) is None


@pytest.mark.parametrize("wanted", [State.DRAFT, State.SCHEDULED])
def test_a_published_brief_stays_published(wanted: State) -> None:
    with pytest.raises(InvalidTransition):
        plan(State.PUBLISHED, wanted, LATER, NOW)
    assert plan(State.PUBLISHED, State.PUBLISHED, None, NOW) is None


@pytest.mark.parametrize(("time", "code"), [(None, "missing"), (NOW, "in_past")])
def test_a_scheduled_brief_needs_a_time_to_come(time: datetime | None, code: str) -> None:
    with pytest.raises(InvalidTime) as error:
        plan(State.DRAFT, State.SCHEDULED, time, NOW)
    assert error.value.code == code


def test_a_brief_whose_time_just_came_can_still_be_edited() -> None:
    assert plan(State.SCHEDULED, State.SCHEDULED, NOW, NOW, kept_time=True) == NOW
