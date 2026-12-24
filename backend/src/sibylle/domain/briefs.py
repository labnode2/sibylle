"""The life of a brief (« brève »).

draft → scheduled | published, scheduled → draft | published (at its time, or at once)
A published brief stays published: the newsroom has read it, it is edited or deleted.
"""

from datetime import datetime
from enum import StrEnum


class State(StrEnum):
    # Seen by its author alone.
    DRAFT = "draft"
    # Seen by the newsroom's writers until its time comes, then by everyone.
    SCHEDULED = "scheduled"
    PUBLISHED = "published"


class InvalidTransition(Exception):
    """A published brief neither goes back nor waits for a time."""


class InvalidTime(Exception):
    """The time of a scheduled brief is `missing`, or `in_past`."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


def plan(
    current: State | None,
    wanted: State,
    publish_at: datetime | None,
    now: datetime,
    *,
    kept_time: bool = False,
) -> datetime | None:
    """Checks a brief may go from `current` (None: being written) to `wanted`, and returns when
    it will be published: a time for a scheduled one only. `kept_time`: the time was already
    its own, so it may just have come, before the worker published it."""
    if current is State.PUBLISHED and wanted is not State.PUBLISHED:
        raise InvalidTransition
    if wanted is not State.SCHEDULED:
        return None
    if publish_at is None:
        raise InvalidTime("missing")
    if publish_at <= now and not kept_time:
        raise InvalidTime("in_past")
    return publish_at
