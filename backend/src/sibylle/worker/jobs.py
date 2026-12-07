"""The worker's jobs. Each one reads the state in the database and moves it forward, so running
it twice, or after a restart, never does anything twice.

`sibylle jobs run <name>` runs one job once (tests, simulated clock); `sibylle worker` schedules
them all.
"""

import logging
import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any

from sqlalchemy import delete, select

from sibylle import clock
from sibylle.config import get_settings
from sibylle.db.session import transaction
from sibylle.notify.dispatch import dispatch
from sibylle.notify.email import Renderer, SmtpSender
from sibylle.notify.push import WebPushSender

log = logging.getLogger(__name__)


@dataclass(frozen=True)
class Job:
    name: str
    # APScheduler cron fields in Paris time, for instance {"minute": "*"}.
    cron: dict[str, Any]
    run: Callable[[], Awaitable[Any]]


REGISTRY: dict[str, Job] = {}


def job[F: Callable[..., Awaitable[Any]]](name: str, **cron: Any) -> Callable[[F], F]:
    """Registers a job; it keeps its own signature for direct calls."""

    def register(run: F) -> F:
        REGISTRY[name] = Job(name, cron, run)
        return run

    return register


@job("dispatch_notifications", minute="*")
async def dispatch_notifications() -> int:
    settings = get_settings()
    push = WebPushSender(settings) if settings.vapid_private_key else None
    return await dispatch(SmtpSender(settings), Renderer(), push)


@job("closing_soon_alerts", minute="*")
async def closing_soon_alerts() -> int:
    """Queues « ferme dans 2 h » for the members who have not bet yet."""
    from sibylle.services import notifications

    async with transaction() as session:
        return await notifications.queue_closing_soon(session)


@job("designation_reminders", minute="*")
async def designation_reminders() -> int:
    """Queues the reminders of the results still to designate."""
    from sibylle.services import notifications

    async with transaction() as session:
        return await notifications.queue_designation_reminders(session)


@job("wordle_reminders", minute="*")
async def wordle_reminders() -> int:
    """Queues, from 18:00 (Paris), « Wordle pas encore fait » for the members who switched it on
    and whose game of the day is not over. Checked every minute until midnight, like the others,
    so that a worker restarted after 18:00 still sends it, and a member who turns it on later in
    the evening gets that day's."""
    from sibylle.services import notifications

    async with transaction() as session:
        return await notifications.queue_wordle_reminders(session)


@job("close_finished_seasons", minute="*")
async def close_finished_seasons(org_id: uuid.UUID | None = None) -> int:
    """Closes each newsroom's season once it is over and its bets have their results; returns
    how many closures were done.

    Checked every minute rather than once at midnight, so that a worker restarted after
    midnight, or a last result designated days later, still closes the season straight away.
    Seasons held back close one after the other, oldest first. `org_id` keeps one newsroom only
    (`sibylle seasons close --org`, for tests on a shared database).
    """
    from sibylle.services import seasons

    async with transaction() as session:
        await seasons.ensure_seasons(session)
    closed = 0
    while True:
        async with transaction() as session:
            due = await seasons.due(session, org_id)
        done = 0
        for org, season_id in due:
            async with transaction() as session:
                done += await seasons.close(session, org, season_id)
        closed += done
        if not done:
            return closed


@job("grant_weekly_coins", minute="*")
async def grant_weekly_coins(org_id: uuid.UUID | None = None) -> int:
    """Turns each member's gold laurels into coins, once a week from Monday 00:00 (Paris).

    Checked every minute, like the season closure, so that a worker restarted later on Monday
    still does the week's conversion. `org_id` keeps one newsroom only (`sibylle coins grant
    --org`, for tests on a shared database).
    """
    from sibylle.services import coins

    async with transaction() as session:
        return await coins.grant_week(session, org_id=org_id)


@job("pay_runner_week", minute="*")
async def pay_runner_week(org_id: uuid.UUID | None = None) -> int:
    """Pays the ball's race of the past week, once per newsroom, from Monday 00:30 (Paris): a
    run started on Sunday evening may still finish until then. A week whose games no longer had
    the race when it ended pays nothing (research.md J7).

    Checked every minute, like the coins, so that a worker restarted later still pays. `org_id`
    keeps one newsroom only (`sibylle games pay-runner --org`, for tests on a shared database).
    """
    from sibylle.services import minigames

    async with transaction() as session:
        return await minigames.pay_runner_week(session, org_id=org_id)


@job("reveal_pixel_puzzles", minute="*")
async def reveal_pixel_puzzles(org_id: uuid.UUID | None = None) -> int:
    """Ends the Pixel mystère drawings whose end has come or that everyone found, brings the
    end of the others up to date (the rule of the half, the weeks to come) and records their
    pixels shown so far, and starts the next ones (research.md J4). A week without Pixel mystère
    ends the drawing in play at its first minute, its word given, and starts none (J7). Checked
    every minute, so that a worker restarted later catches up. `org_id` keeps one newsroom only
    (`sibylle games reveal-pixel --org`)."""
    from sibylle.services import minigames

    async with transaction() as session:
        return await minigames.reveal_pixel_puzzles(session, org_id=org_id)


@job("prepare_wordle_day", minute="*")
async def prepare_wordle_day() -> int:
    """Wordle's day, from midnight (Paris) on: first the day's sync of the word file, if it is
    still to do, then the word of the day of each newsroom that has none yet; returns how many
    words it drew (services/wordle_lists.py, services/minigames.py).

    Checked every minute, like the others, so that a worker restarted later still does both, and
    a sync that failed is tried again, every quarter of an hour at most, until one works.
    """
    from sibylle.services import minigames, wordle_lists

    await wordle_lists.sync()
    async with transaction() as session:
        return await minigames.prepare_wordle_day(session)


@job("purge_sign_in_attempts", hour=4, minute=10)
async def purge_sign_in_attempts() -> int:
    """Deletes, once a day, the sign-ins through Keycloak started and never finished, past their
    10 minutes (specs/002-keycloak-auth/data-model.md); returns how many went."""
    from sibylle.db.models import SignInAttempt

    async with transaction() as session:
        expired = await session.scalars(
            delete(SignInAttempt)
            .where(SignInAttempt.expires_at <= clock.now())
            .returning(SignInAttempt.id)
        )
        return len(expired.all())


@job("check_ledger_caches", hour=3, minute=40)
async def check_ledger_caches(org_id: uuid.UUID | None = None) -> int:
    """Compares, each night and for each newsroom, every member's cached balance and season
    score with the sums of the laurels ledger, and their coins with the sum of their coin
    entries; logs each mismatch and returns how many there were. It repairs nothing: a drift is
    a bug to look into. `org_id` keeps one newsroom only."""
    from sibylle.db.models import Organisation
    from sibylle.services import coins, ledger

    async with transaction() as session:
        query = select(Organisation.id).order_by(Organisation.id)
        if org_id is not None:
            query = query.where(Organisation.id == org_id)
        orgs = (await session.scalars(query)).all()
    found = 0
    for org in orgs:
        async with transaction() as session:
            laurels = await ledger.check_caches(session, org)
            coin_drifts = await coins.check_caches(session, org)
        for drift in laurels:
            log.error(
                "laurels cache differs from the ledger",
                extra={
                    "org_id": str(org),
                    "membership_id": str(drift.membership_id),
                    "balance": drift.balance,
                    "ledger_balance": drift.ledger_balance,
                    "season_score": drift.season_score,
                    "ledger_season_score": drift.ledger_season_score,
                },
            )
        for coin_drift in coin_drifts:
            log.error(
                "coins cache differs from the coin entries",
                extra={
                    "org_id": str(org),
                    "membership_id": str(coin_drift.membership_id),
                    "coins": coin_drift.coins,
                    "ledger_coins": coin_drift.ledger_coins,
                },
            )
        found += len(laurels) + len(coin_drifts)
    return found


@job("advance_pronos", minute="*")
async def advance_pronos() -> int:
    """Opens the scheduled pronos and closes the open ones whose time has come."""
    from sibylle.db.models import Prono
    from sibylle.domain.lifecycle import State
    from sibylle.services.pronos import set_state

    async with transaction() as session:
        now = clock.now()
        due = (
            await session.scalars(
                select(Prono)
                .where(
                    (
                        (Prono.state == State.SCHEDULED.value)
                        & Prono.opens_at.is_not(None)
                        & (Prono.opens_at <= now)
                    )
                    | (
                        (Prono.state == State.OPEN.value)
                        & Prono.closes_at.is_not(None)
                        & (Prono.closes_at <= now)
                    )
                )
                .with_for_update(skip_locked=True)
            )
        ).all()
        for prono in due:
            if prono.state == State.SCHEDULED.value:
                await set_state(session, prono, State.OPEN, "opened")
            else:
                await set_state(session, prono, State.CLOSED, "closed")
        return len(due)
