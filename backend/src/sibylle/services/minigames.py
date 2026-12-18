"""The mini-games of the week: the ball's race (US9, research.md J3 and R19) and Pixel mystère
(US10, J4).

The race: the server opens each run (seed, start) and counts the week's attempts; the game runs
in the browser and sends its score and duration, which the server checks before keeping them. On
Monday, the past week's ranking is paid to the balance, once per newsroom.

Pixel mystère (research.md J4): a journalist posts a drawing and its word; one drawing is active
per newsroom, the others wait. A drawing that starts on a day ends at 08:00 seven days later, or
sooner: once more than half of the players found, at the first 08:00 at least 24 hours on (the
rule of the half), and on the Monday 00:00 of a week without Pixel mystère. That effective end is
kept with the drawing, and everything runs to it: the pixels show in a line from an anchor to all
of them at the end, and whoever finds the word is paid at once, by the pixels shown, 50 laurels
with none falling to 3 with all of them, whatever the rank. Its author is paid 25 laurels when
it starts, then, as the others find, a share of at most 25 more by the part of them who found.
The game ends there, or as soon as every other member found; the next drawing starts at the
first 12:00 at least 4 hours after.
Its author may change all of a drawing while it waits, only its description once in play.
Once over, a drawing goes to the newsroom's museum, whole and with its word.

Both follow the week's games (US12, research.md J7). Out of them, the race opens and finishes no
run, and Monday does not pay its week; Pixel mystère takes no guess and starts no drawing, and
the drawing in play ends with its word given.
"""

import base64
import secrets
import uuid
from collections.abc import Callable, Iterable, Sequence
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import exists, func, select, true, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from sibylle import clock
from sibylle.api.errors import AppError
from sibylle.config import get_settings
from sibylle.db.models import (
    LedgerEntry,
    Membership,
    MinigamePayout,
    Organisation,
    PixelFind,
    PixelGuess,
    PixelPuzzle,
    RunnerRun,
    WordleDay,
    WordleGame,
)
from sibylle.domain.game_schedule import Game
from sibylle.domain.ledger import minigame, pixel_author_bonus, pixel_author_find
from sibylle.domain.ledger import wheel as wheel_laurels
from sibylle.domain.minigames import (
    PIXEL_AUTHOR_BONUS,
    PIXEL_GUESSES_PER_DAY,
    RUN_MAX,
    RUNNER_ATTEMPTS,
    WORDLE_TRIES,
    WORDS_MAX,
    RunResult,
    WordleResult,
    WordleStreak,
    drawing_end,
    masked,
    more_than_half,
    next_start,
    normalize_word,
    pixel_author_share,
    pixel_gain,
    plausible,
    rank_runner,
    rank_wordle,
    reveal_order,
    revealed_at,
    round_end,
    runner_gains,
    rush_end,
    rushed,
    valid_word,
    week_to_pay,
    word_shape,
    wordle_allowed,
    wordle_answer,
    wordle_gain,
    wordle_hint,
    wordle_level,
    wordle_marks,
    wordle_pick,
    wordle_streak,
    wordle_tries,
    wordle_word,
)
from sibylle.domain.permissions import Action, can
from sibylle.domain.pixels import decode
from sibylle.domain.seasons import PARIS, week_start
from sibylle.realtime import bus
from sibylle.services import ledger, seasons, wheel, wordle_lists
from sibylle.services.game_schedule import games_of
from sibylle.services.orgs import checked_drawing, public_member, unlocked_colors

TOP = 10
# The browser's clock and the server's may differ a little.
CLOCK_SLACK_MS = 2_000


async def _on(
    session: AsyncSession, org_id: uuid.UUID, game: Game, week: date | None = None
) -> bool:
    """Whether the game is among the newsroom's games of that week (this week by default)."""
    return game in await games_of(session, org_id, week or week_start(clock.now()))


async def games(session: AsyncSession, member: Membership) -> dict[str, Any]:
    """What a member sees of the games: those of the current week, and the state of each. As on
    la une, Pixel mystère shows only what the newsroom sees so far, even to whoever found it or
    drew it: the whole drawing and its word stay on the game's own page."""
    scheduled = await games_of(session, member.org_id, week_start(clock.now()))
    return {
        "scheduled": scheduled,
        "runner": await runner_status(session, member) if "runner" in scheduled else None,
        "pixel": await pixel_status(session, member, on="pixel" in scheduled, home=True),
        "wordle": await wordle_status(session, member),
        "wheel": await wheel.summary(session, member) if get_settings().feature_wheel else None,
    }


async def _ranking(session: AsyncSession, org_id: uuid.UUID, week: date) -> list[RunResult]:
    """The week's finished runs of the newsroom's active members, best run each, best first."""
    rows = await session.execute(
        select(RunnerRun.membership_id, RunnerRun.score, RunnerRun.finished_at)
        .join(Membership, Membership.id == RunnerRun.membership_id)
        .where(
            RunnerRun.org_id == org_id,
            RunnerRun.week_start == week,
            RunnerRun.finished_at.is_not(None),
            RunnerRun.score > 0,
            Membership.status == "active",
        )
    )
    return rank_runner(
        RunResult(member_id, score, finished_at)
        for member_id, score, finished_at in rows
        if score is not None and finished_at is not None
    )


async def _top(session: AsyncSession, ranked: list[RunResult]) -> list[dict[str, Any]]:
    shown = ranked[:TOP]
    members = {
        member.id: member
        for member in await session.scalars(
            select(Membership).where(Membership.id.in_([run.member_id for run in shown]))
        )
    }
    return [
        {"member": members[run.member_id], "score": run.score, "rank": rank}
        for rank, run in enumerate(shown, start=1)
    ]


async def _attempts(session: AsyncSession, member: Membership, week: date) -> int:
    count = await session.scalar(
        select(func.count())
        .select_from(RunnerRun)
        .where(RunnerRun.membership_id == member.id, RunnerRun.week_start == week)
    )
    return int(count or 0)


async def runner_status(session: AsyncSession, member: Membership) -> dict[str, Any]:
    week = week_start(clock.now())
    ranked = await _ranking(session, member.org_id, week)
    mine = next((run for run in ranked if run.member_id == member.id), None)
    return {
        "week_start": week,
        "attempts_left": max(0, RUNNER_ATTEMPTS - await _attempts(session, member, week)),
        "my_best": mine.score if mine else None,
        "top": await _top(session, ranked),
    }


async def start_run(session: AsyncSession, member: Membership) -> RunnerRun:
    """Opens a run; it counts as an attempt even if it is never finished."""
    # One attempt at a time per member, so two taps cannot open a sixth run.
    await session.execute(select(Membership.id).where(Membership.id == member.id).with_for_update())
    week = week_start(clock.now())
    if not await _on(session, member.org_id, "runner", week):
        raise AppError("game_not_scheduled")
    if await _attempts(session, member, week) >= RUNNER_ATTEMPTS:
        raise AppError("attempts_exhausted")
    run = RunnerRun(
        org_id=member.org_id,
        membership_id=member.id,
        week_start=week,
        seed=secrets.randbits(31),
    )
    session.add(run)
    await session.flush()
    return run


async def finish_run(
    session: AsyncSession, member: Membership, run_id: uuid.UUID, score: int, duration_ms: int
) -> dict[str, Any]:
    run = await session.scalar(
        select(RunnerRun)
        .where(RunnerRun.id == run_id, RunnerRun.membership_id == member.id)
        .with_for_update()
    )
    if run is None:
        raise AppError("not_found")
    if run.finished_at is not None:
        raise AppError("run_finished")
    # A run counts for the week it started in, even when it ends on the Monday after.
    if not await _on(session, member.org_id, "runner", run.week_start):
        raise AppError("game_not_scheduled")
    now = clock.now()
    elapsed_ms = int((now - run.started_at).total_seconds() * 1000)
    if elapsed_ms > RUN_MAX.total_seconds() * 1000 + CLOCK_SLACK_MS:
        raise AppError("validation_error", {"duration_ms": "run_expired"})
    if duration_ms > elapsed_ms + CLOCK_SLACK_MS:
        raise AppError("validation_error", {"duration_ms": "longer_than_run"})
    if not plausible(score, duration_ms):
        raise AppError("validation_error", {"score": "implausible"})
    run.finished_at = now
    run.score = score
    run.duration_ms = duration_ms
    await session.flush()

    ranked = await _ranking(session, member.org_id, run.week_start)
    top = await _top(session, ranked)
    await bus.publish(
        session,
        "games.runner.updated",
        {
            "week_start": run.week_start.isoformat(),
            "top": [
                {"member": public_member(row["member"]), "score": row["score"], "rank": row["rank"]}
                for row in top
            ],
        },
        topics=[f"org:{member.org_id}"],
    )
    rank, best = next(
        ((i, r.score) for i, r in enumerate(ranked, start=1) if r.member_id == member.id),
        (None, score),
    )
    return {"score": score, "my_best": best, "rank": rank}


async def pay_runner_week(session: AsyncSession, *, org_id: uuid.UUID | None = None) -> int:
    """Pays the last finished week to each newsroom's players, once; returns how many were paid.

    A newsroom whose season closure is due waits for it, so that the season's reset never wipes
    the gains out. A week whose games no longer had the race when it ended is not paid. `org_id`
    keeps one newsroom only (tests on a shared database).
    """
    week = week_to_pay(clock.now())
    period = week.isoformat()
    newsroom = RunnerRun.org_id == org_id if org_id is not None else true()
    org_ids = (
        await session.scalars(
            select(RunnerRun.org_id)
            .join(Organisation, Organisation.id == RunnerRun.org_id)
            .where(
                newsroom,
                RunnerRun.week_start == week,
                RunnerRun.finished_at.is_not(None),
                Organisation.deleted_at.is_(None),
            )
            .distinct()
            .order_by(RunnerRun.org_id)
        )
    ).all()
    paid = 0
    for org in org_ids:
        if await seasons.due(session, org) or not await _on(session, org, "runner", week):
            continue
        claimed = await session.scalar(
            insert(MinigamePayout)
            .values(org_id=org, game="runner", period_key=period, paid_at=clock.now())
            .on_conflict_do_nothing()
            .returning(MinigamePayout.org_id)
        )
        if claimed is None:
            continue
        gains = runner_gains(await _ranking(session, org, week))
        # Locked in id order, like the settlements, so that both cannot deadlock.
        await session.execute(
            select(Membership.id)
            .where(Membership.id.in_([member_id for member_id, _ in gains]))
            .order_by(Membership.id)
            .with_for_update()
        )
        for member_id, gain in gains:
            await ledger.append(session, member_id, minigame(gain), reason=f"runner:{period}")
        paid += len(gains)
    return paid


# Pixel mystère


def _today() -> date:
    return clock.now().astimezone(PARIS).date()


async def _current(
    session: AsyncSession, org_id: uuid.UUID, *, lock: bool = False
) -> PixelPuzzle | None:
    """The active drawing, or else the last finished one (its word stays up until the next)."""
    query = (
        select(PixelPuzzle)
        .where(PixelPuzzle.org_id == org_id, PixelPuzzle.state.in_(("active", "finished")))
        .order_by((PixelPuzzle.state == "active").desc(), PixelPuzzle.finished_at.desc())
        .limit(1)
    )
    if lock:
        query = query.with_for_update()
    puzzle: PixelPuzzle | None = await session.scalar(query)
    return puzzle


async def _finds(session: AsyncSession, puzzle: PixelPuzzle) -> list[tuple[PixelFind, Membership]]:
    rows = await session.execute(
        select(PixelFind, Membership)
        .join(Membership, Membership.id == PixelFind.membership_id)
        .where(PixelFind.puzzle_id == puzzle.id)
        .order_by(PixelFind.rank)
    )
    return [(found, member) for found, member in rows]


async def _guesses_today(session: AsyncSession, puzzle: PixelPuzzle, member: Membership) -> int:
    count = await session.scalar(
        select(func.count())
        .select_from(PixelGuess)
        .where(
            PixelGuess.puzzle_id == puzzle.id,
            PixelGuess.membership_id == member.id,
            PixelGuess.day == _today(),
        )
    )
    return int(count or 0)


def _total(puzzle: PixelPuzzle) -> int:
    return int(puzzle.drawing["size"]) ** 2


def _shown(puzzle: PixelPuzzle, now: datetime | None = None) -> int:
    """The pixels showing `now`: worked out from the clock, the anchor and the end, not read
    from the last reveal."""
    if puzzle.state != "active":
        return _total(puzzle) if puzzle.state == "finished" else puzzle.revealed_count
    assert puzzle.reveal_anchor_at is not None and puzzle.ends_at is not None
    return revealed_at(
        _total(puzzle),
        puzzle.reveal_anchor_at,
        puzzle.reveal_anchor_count,
        puzzle.ends_at,
        now or clock.now(),
    )


def _gain_now(puzzle: PixelPuzzle, now: datetime | None = None) -> int:
    """The laurels whoever finds the word now would win: they follow the pixels shown."""
    return pixel_gain(_shown(puzzle, now), _total(puzzle))


def _rushed(puzzle: PixelPuzzle) -> bool:
    """Whether the rule of the half brought the end of the drawing in play forward."""
    if puzzle.state != "active":
        return False
    assert puzzle.round_ends_at is not None and puzzle.ends_at is not None
    return rushed(puzzle.round_ends_at, puzzle.rush_ends_at, puzzle.ends_at)


async def _monday_off(
    session: AsyncSession, org_id: uuid.UUID, now: datetime, before: datetime
) -> datetime | None:
    """The Monday 00:00 (Paris) of the first week to come without Pixel mystère, if it comes
    before `before`."""
    week = week_start(now)
    while True:
        week += timedelta(days=7)
        monday = datetime(week.year, week.month, week.day, tzinfo=PARIS)
        if monday >= before:
            return None
        if not await _on(session, org_id, "pixel", week):
            return monday


async def _end(session: AsyncSession, puzzle: PixelPuzzle, now: datetime) -> datetime:
    """When the drawing's last pixels show (`drawing_end`), from the weeks planned now."""
    assert puzzle.round_ends_at is not None
    monday = await _monday_off(session, puzzle.org_id, now, puzzle.round_ends_at)
    return drawing_end(puzzle.round_ends_at, puzzle.rush_ends_at, monday)


async def _author_earned(
    session: AsyncSession,
    puzzle: PixelPuzzle,
    kinds: Sequence[str] = ("pixel_author_bonus", "pixel_author_find"),
) -> int:
    """What a drawing has paid its author so far: the bonus and the share of the finds, or only
    those of `kinds`."""
    total = await session.scalar(
        select(func.coalesce(func.sum(LedgerEntry.amount), 0)).where(
            LedgerEntry.membership_id == puzzle.author_membership_id,
            LedgerEntry.kind.in_(kinds),
            LedgerEntry.reason.like(f"pixel-%:{puzzle.id}%"),
        )
    )
    return int(total or 0)


async def pixel_status(
    session: AsyncSession, member: Membership, *, on: bool | None = None, home: bool = False
) -> dict[str, Any] | None:
    """What a member sees: the pixels shown so far, or the whole drawing and its word once they
    found it, drew it, or the game ended. In a week without Pixel mystère (`on` false), only the
    last drawing once finished, so that the word of a drawing stopped by the planning is given.
    For la une (`home`), the whole drawing and the word only once the game ended: whoever found
    or drew it sees it masked like everyone else. On the game's page, whoever sees the whole
    drawing in play gets it masked as well (`masked`), to see where the others are. Who drew it,
    and the description they gave it, are no secret, even in play."""
    if on is None:
        on = await _on(session, member.org_id, "pixel")
    puzzle = await _current(session, member.org_id)
    if puzzle is None or (not on and puzzle.state != "finished"):
        return None
    author = await session.get(Membership, puzzle.author_membership_id)
    assert author is not None
    finds = await _finds(session, puzzle)
    found = any(m.id == member.id for _, m in finds)
    mine = puzzle.author_membership_id == member.id
    open_book = puzzle.state == "finished" or (not home and (found or mine))
    pixels = decode(puzzle.drawing)
    active = puzzle.state == "active"
    now = clock.now()
    shown = _shown(puzzle, now)
    newsroom = masked(pixels, puzzle.reveal_order, shown)
    left = 0
    if active and not found and not mine:
        left = max(0, PIXEL_GUESSES_PER_DAY - await _guesses_today(session, puzzle, member))
    return {
        "puzzle_id": puzzle.id,
        "size": puzzle.drawing["size"],
        "author": public_member(author),
        # Like the author, the description is no secret: everyone reads it from the start.
        "description": puzzle.description,
        "revealed": base64.b64encode(pixels if open_book else newsroom).decode(),
        # What the newsroom sees so far, even for whoever sees the whole drawing.
        "revealed_count": shown,
        # And the drawing as the newsroom sees it, for whoever sees it whole while in play.
        "masked": base64.b64encode(newsroom).decode() if open_book and active else None,
        **word_shape(puzzle.words[0]),
        "guesses_left_today": left,
        "finds": [{"member": m, "rank": f.rank} for f, m in finds],
        "found_by_me": found,
        "mine": mine,
        "state": puzzle.state,
        "word": puzzle.words[0] if open_book else None,
        "words": puzzle.words if open_book else None,
        "ends_at": puzzle.ends_at if active else None,
        "reveal_anchor_at": puzzle.reveal_anchor_at if active else None,
        "reveal_anchor_count": puzzle.reveal_anchor_count if active else None,
        "rushed": _rushed(puzzle),
        "author_earned": await _author_earned(session, puzzle) if mine else None,
        "gain_now": _gain_now(puzzle, now) if active and not found and not mine else None,
        # Once finished, when the next drawing may start.
        "next_start_at": puzzle.next_start_at,
    }


async def _activate(session: AsyncSession, puzzle: PixelPuzzle, now: datetime) -> None:
    """Opens the drawing: no pixel yet, all of them at its end."""
    puzzle.round_ends_at = round_end(now)
    # Worked out while the drawing still waits: the planning's queries may flush it as it is.
    puzzle.ends_at = await _end(session, puzzle, now)
    puzzle.state = "active"
    puzzle.started_at = now
    puzzle.reveal_anchor_at, puzzle.reveal_anchor_count = now, 0
    puzzle.revealed_count = 0
    await session.flush()
    # Only a queued drawing is activated, under the newsroom's lock: the bonus is paid once.
    await ledger.append(
        session,
        puzzle.author_membership_id,
        pixel_author_bonus(PIXEL_AUTHOR_BONUS),
        reason=f"pixel-bonus:{puzzle.id}",
    )
    await bus.publish(
        session,
        "games.pixel.revealed",
        {"puzzle_id": str(puzzle.id), "revealed_count": puzzle.revealed_count},
        topics=[f"org:{puzzle.org_id}"],
    )


async def _lock_newsroom(session: AsyncSession, org_id: uuid.UUID) -> None:
    """The newsroom's lock on its drawings to come, until the commit: one starts at a time
    (`_activate_next`), and none starts while its author changes it (`edit_puzzle`)."""
    await session.execute(
        select(Organisation.id).where(Organisation.id == org_id).with_for_update(key_share=True)
    )


async def _activate_next(session: AsyncSession, org_id: uuid.UUID) -> bool:
    """Starts the oldest waiting drawing when Pixel mystère is among the week's games, none is
    active and the time to start the next one has come (the last one finished's `next_start_at`:
    12:00 at least 4 hours after it ended, or after the end it had if everyone found it). Returns
    whether one started."""
    # One activation at a time per newsroom: two posts at once cannot both start theirs.
    await _lock_newsroom(session, org_id)
    if not await _on(session, org_id, "pixel"):
        return False
    states = dict(
        (
            await session.execute(
                select(PixelPuzzle.state, func.max(PixelPuzzle.next_start_at))
                .where(PixelPuzzle.org_id == org_id)
                .group_by(PixelPuzzle.state)
            )
        ).all()
    )
    if "active" in states or "queued" not in states:
        return False
    now = clock.now()
    starts_at = states.get("finished")
    if starts_at is not None and now < starts_at:
        return False
    waiting = await session.scalar(
        select(PixelPuzzle)
        .where(PixelPuzzle.org_id == org_id, PixelPuzzle.state == "queued")
        .order_by(PixelPuzzle.created_at, PixelPuzzle.id)
        .limit(1)
        .with_for_update(skip_locked=True)
    )
    if waiting is None:
        return False
    await _activate(session, waiting, now)
    return True


async def _finish(session: AsyncSession, puzzle: PixelPuzzle, *, found: bool = False) -> None:
    """Ends the drawing, its word given to all, and sets when the next one may start
    (`next_start`). A drawing that ran to its end ended there, even if the worker saw it a minute
    later: the next one starts at 12:00 after an end at 08:00. One stopped by the planning ends
    now, and the next one counts from now. One `found` by everyone ends now too, but the next one
    waits as if it had not: it counts from the end the drawing had then, the rule of the half
    applied, so that a newsroom that finds fast does not get a drawing a day."""
    now = clock.now()
    finished_at = min(now, puzzle.ends_at) if puzzle.ends_at is not None else now
    ended_at = finished_at
    if found:
        # Worked out while the drawing is still in play: these queries may flush it as it is.
        await _cross_half(session, puzzle, now)
        ended_at = await _end(session, puzzle, now)
    puzzle.state = "finished"
    puzzle.finished_at = finished_at
    puzzle.next_start_at = next_start(ended_at)
    puzzle.revealed_count = _total(puzzle)
    await session.flush()
    await bus.publish(
        session,
        "games.pixel.finished",
        {"puzzle_id": str(puzzle.id), "word": puzzle.words[0]},
        topics=[f"org:{puzzle.org_id}"],
    )


async def _players(session: AsyncSession, puzzle: PixelPuzzle) -> tuple[int, int]:
    """The drawing's players, every active member but its author, and how many of them found
    the word. A member who left counts in neither."""
    found = Membership.id.in_(
        select(PixelFind.membership_id).where(PixelFind.puzzle_id == puzzle.id)
    )
    players, finders = (
        await session.execute(
            select(func.count(), func.count().filter(found))
            .select_from(Membership)
            .where(
                Membership.org_id == puzzle.org_id,
                Membership.status == "active",
                Membership.id != puzzle.author_membership_id,
            )
        )
    ).one()
    return int(players), int(finders)


async def _everyone_found(session: AsyncSession, puzzle: PixelPuzzle) -> bool:
    """Every active member but the author has found the word."""
    players, finders = await _players(session, puzzle)
    return finders == players


async def _cross_half(session: AsyncSession, puzzle: PixelPuzzle, now: datetime) -> None:
    """The rule of the half: once more than half of its players found, the drawing gets the end
    the rule sets from now (`rush_end`), kept then, even if members come."""
    if puzzle.rush_ends_at is None:
        players, finders = await _players(session, puzzle)
        if more_than_half(finders, players):
            puzzle.rush_ends_at = rush_end(now)


async def _follow(session: AsyncSession, puzzle: PixelPuzzle, now: datetime) -> bool:
    """Brings the end of the drawing in play up to date: the rule of the half (`_cross_half`)
    and the weeks planned. When the end moves, the pixels go on from those showing now, at the
    new pace: never one fewer, never a jump; the screens are told. Returns whether it moved."""
    await _cross_half(session, puzzle, now)
    end = await _end(session, puzzle, now)
    if end == puzzle.ends_at:
        return False
    shown = _shown(puzzle, now)
    puzzle.reveal_anchor_at, puzzle.reveal_anchor_count = now, shown
    puzzle.ends_at = end
    puzzle.revealed_count = shown
    await session.flush()
    await bus.publish(
        session,
        "games.pixel.revealed",
        {"puzzle_id": str(puzzle.id), "revealed_count": shown},
        topics=[f"org:{puzzle.org_id}"],
    )
    return True


async def post_puzzle(
    session: AsyncSession,
    member: Membership,
    drawing: dict[str, Any],
    word: str,
    other_words: Sequence[str] = (),
    description: str | None = None,
) -> PixelPuzzle:
    """A journalist's drawing, its words and, if they want, a short description: the spaces around
    it go, and an empty one is none."""
    if not can(member.role, Action.CREATE_PUZZLE):
        raise AppError("forbidden")
    checked = await _checked_drawing(session, member, drawing)
    words, normalized = _checked_words(word, other_words)
    puzzle = PixelPuzzle(
        org_id=member.org_id,
        author_membership_id=member.id,
        drawing=checked,
        words=words,
        words_normalized=normalized,
        description=_description(description),
        reveal_order=reveal_order(int(checked["size"])),
    )
    session.add(puzzle)
    await session.flush()
    await _activate_next(session, member.org_id)
    return puzzle


async def edit_puzzle(
    session: AsyncSession, member: Membership, puzzle_id: uuid.UUID, changes: dict[str, Any]
) -> PixelPuzzle:
    """Its author changes their drawing, by the fields given in `changes` (`drawing`, `word`,
    `other_words`, `description`), the others staying as they are. While it waits, all of it,
    checked as `post_puzzle` checks it, its pixels to show in a new order if its size changes. In
    play, only its description: pixels show and players may have found (`locked` for the rest);
    the screens are told. Once over, nothing. Nobody else's, even for the editor."""
    puzzle = await session.get(PixelPuzzle, puzzle_id)
    if puzzle is None or puzzle.org_id != member.org_id:
        raise AppError("not_found")
    if puzzle.author_membership_id != member.id:
        raise AppError("forbidden")
    if puzzle.state == "queued":
        # Under the newsroom's lock, as `_activate_next`: it does not start meanwhile.
        await _lock_newsroom(session, member.org_id)
        await session.refresh(puzzle)
    elif puzzle.state == "active":
        # Under its own lock, as a guess: it does not end meanwhile.
        await session.refresh(puzzle, with_for_update=True)
    if puzzle.state == "finished":
        raise AppError("invalid_state")
    if puzzle.state == "active":
        locked = {name: "locked" for name in changes if name != "description"}
        if locked:
            raise AppError("validation_error", locked)
    if "drawing" in changes:
        drawing = await _checked_drawing(session, member, changes["drawing"])
        if drawing["size"] != puzzle.drawing["size"]:
            puzzle.reveal_order = reveal_order(int(drawing["size"]))
        puzzle.drawing = drawing
    if "word" in changes or "other_words" in changes:
        puzzle.words, puzzle.words_normalized = _checked_words(
            changes.get("word", puzzle.words[0]), changes.get("other_words", puzzle.words[1:])
        )
    if "description" in changes:
        description = _description(changes["description"])
        if puzzle.state == "active" and description != puzzle.description:
            await bus.publish(
                session,
                "games.pixel.edited",
                {"puzzle_id": str(puzzle.id)},
                topics=[f"org:{puzzle.org_id}"],
            )
        puzzle.description = description
    await session.flush()
    return puzzle


async def _checked_drawing(
    session: AsyncSession, member: Membership, drawing: dict[str, Any]
) -> dict[str, Any]:
    """A drawing in the base palette and the colours its author unlocked."""
    return checked_drawing("drawing", drawing, await unlocked_colors(session, member))


def _checked_words(word: str, other_words: Iterable[str]) -> tuple[list[str], list[str]]:
    """The main word then the others, each made of letters, spaces single, 5 at most, none twice
    once normalized; and those normalized words, which the guesses are compared to."""
    word = " ".join(word.split())
    if not valid_word(word):
        raise AppError("validation_error", {"word": "invalid"})
    words = [word]
    for other in other_words:
        other = " ".join(other.split())
        if not valid_word(other):
            raise AppError("validation_error", {"other_words": "invalid"})
        words.append(other)
    if len(words) > WORDS_MAX:
        raise AppError("validation_error", {"other_words": "too_many"})
    normalized = [normalize_word(w) for w in words]
    if len(set(normalized)) != len(normalized):
        raise AppError("validation_error", {"other_words": "duplicate"})
    return words, normalized


def _description(text: str | None) -> str | None:
    """A drawing's description: the spaces around it go, and an empty one is none."""
    return (text or "").strip() or None


async def queue(session: AsyncSession, member: Membership) -> list[dict[str, Any]]:
    """The drawings to come, and the one in play, each with who drew it: each journalist sees the
    word, drawing and description of their own only, so that they can still play the others' and
    the drawings to come stay a surprise."""
    if not can(member.role, Action.CREATE_PUZZLE):
        raise AppError("forbidden")
    rows = (
        await session.execute(
            select(PixelPuzzle, Membership)
            .join(Membership, Membership.id == PixelPuzzle.author_membership_id)
            .where(PixelPuzzle.org_id == member.org_id, PixelPuzzle.state.in_(("active", "queued")))
            .order_by((PixelPuzzle.state == "active").desc(), PixelPuzzle.created_at)
        )
    ).all()
    return [queue_item(puzzle, author, member) for puzzle, author in rows]


def queue_item(puzzle: PixelPuzzle, author: Membership, member: Membership) -> dict[str, Any]:
    """A drawing of the queue as `member` sees it: its word, drawing and description if it is
    theirs only."""
    mine = puzzle.author_membership_id == member.id
    return {
        "puzzle_id": puzzle.id,
        "state": puzzle.state,
        "size": puzzle.drawing["size"],
        "author": public_member(author),
        **word_shape(puzzle.words[0]),
        "mine": mine,
        "word": puzzle.words[0] if mine else None,
        "words": puzzle.words if mine else None,
        "drawing": puzzle.drawing if mine else None,
        "description": puzzle.description if mine else None,
        "created_at": puzzle.created_at,
    }


async def museum(session: AsyncSession, member: Membership) -> list[dict[str, Any]]:
    """The newsroom's drawings whose game is over, the latest first: whole, with their main word,
    their description, their author and how many found them. Never one waiting or in play, whose
    word is still to find. Open to every member, whatever the week's games."""
    found = (
        select(func.count())
        .select_from(PixelFind)
        .where(PixelFind.puzzle_id == PixelPuzzle.id)
        .scalar_subquery()
    )
    rows = await session.execute(
        select(
            PixelPuzzle.id,
            PixelPuzzle.drawing,
            PixelPuzzle.words,
            PixelPuzzle.description,
            PixelPuzzle.finished_at,
            Membership,
            found,
        )
        .join(Membership, Membership.id == PixelPuzzle.author_membership_id)
        .where(PixelPuzzle.org_id == member.org_id, PixelPuzzle.state == "finished")
        .order_by(PixelPuzzle.finished_at.desc(), PixelPuzzle.id)
    )
    return [
        {
            "puzzle_id": puzzle_id,
            "size": drawing["size"],
            "drawing": drawing,
            "word": words[0],
            "description": description,
            "author": author,
            "finished_at": finished_at,
            "found_count": count,
        }
        for puzzle_id, drawing, words, description, finished_at, author, count in rows
    ]


async def guess(session: AsyncSession, member: Membership, word: str) -> dict[str, Any]:
    if not await _on(session, member.org_id, "pixel"):
        raise AppError("game_not_scheduled")
    puzzle = await _current(session, member.org_id, lock=True)
    if puzzle is None or puzzle.state != "active":
        raise AppError("invalid_state")
    if puzzle.author_membership_id == member.id:
        raise AppError("forbidden")
    if any(m.id == member.id for _, m in await _finds(session, puzzle)):
        raise AppError("invalid_state")
    if await _guesses_today(session, puzzle, member) >= PIXEL_GUESSES_PER_DAY:
        raise AppError("attempts_exhausted")
    normalized = normalize_word(word)
    correct = normalized in puzzle.words_normalized
    session.add(
        PixelGuess(
            puzzle_id=puzzle.id,
            membership_id=member.id,
            guess_normalized=normalized,
            correct=correct,
            day=_today(),
        )
    )
    await session.flush()
    left = PIXEL_GUESSES_PER_DAY - await _guesses_today(session, puzzle, member)
    if not correct:
        return {"correct": False, "rank": None, "laurels": None, "guesses_left_today": left}

    # The puzzle is locked: ranks are handed out one at a time.
    rank = len(await _finds(session, puzzle)) + 1
    now = clock.now()
    laurels = _gain_now(puzzle, now)
    session.add(PixelFind(puzzle_id=puzzle.id, membership_id=member.id, rank=rank, laurels=laurels))
    await ledger.append(session, member.id, minigame(laurels), reason=f"pixel:{puzzle.words[0]}")
    await _pay_author_share(session, puzzle, rank)
    await bus.publish(
        session,
        "games.pixel.found",
        {"puzzle_id": str(puzzle.id), "member": public_member(member), "rank": rank},
        topics=[f"org:{member.org_id}"],
    )
    if await _everyone_found(session, puzzle):
        await _finish(session, puzzle, found=True)
    else:
        await _follow(session, puzzle, now)
    return {"correct": True, "rank": rank, "laurels": laurels, "guesses_left_today": left}


async def _pay_author_share(session: AsyncSession, puzzle: PixelPuzzle, rank: int) -> None:
    """Pays the drawing's author, at a find, what its share now owes beyond what the finds paid
    so far (`pixel_author_share`, the players counted now). Never takes back: members who come
    lower the share, and the next finds pay nothing until it is above what was paid. The puzzle
    is locked: finds are paid one at a time."""
    players, finders = await _players(session, puzzle)
    owed = pixel_author_share(finders, players) - await _author_earned(
        session, puzzle, ("pixel_author_find",)
    )
    if owed > 0:
        await ledger.append(
            session,
            puzzle.author_membership_id,
            pixel_author_find(owed),
            reason=f"pixel-find:{puzzle.id}:{rank}",
        )


async def reveal_pixel_puzzles(session: AsyncSession, *, org_id: uuid.UUID | None = None) -> int:
    """Each minute: ends the drawings whose end has come, whose newsroom has no Pixel mystère this
    week, or found by everyone (members may have left); brings the others' end up to date
    (`_follow`: members may have left, the weeks to come changed) and records their pixels shown
    so far; starts the waiting ones whose time has come. Returns how many drawings changed."""
    now = clock.now()
    newsroom = PixelPuzzle.org_id == org_id if org_id is not None else true()
    changed = 0
    active = (
        await session.scalars(
            select(PixelPuzzle)
            .where(newsroom, PixelPuzzle.state == "active")
            .with_for_update(skip_locked=True)
        )
    ).all()
    for puzzle in active:
        assert puzzle.ends_at is not None
        over = now >= puzzle.ends_at or not await _on(session, puzzle.org_id, "pixel")
        if over or await _everyone_found(session, puzzle):
            await _finish(session, puzzle, found=not over)
            changed += 1
            continue
        moved = await _follow(session, puzzle, now)
        target = _shown(puzzle, now)
        if target > puzzle.revealed_count:
            puzzle.revealed_count = target
            await bus.publish(
                session,
                "games.pixel.revealed",
                {"puzzle_id": str(puzzle.id), "revealed_count": target},
                topics=[f"org:{puzzle.org_id}"],
            )
            changed += 1
        elif moved:
            changed += 1
    waiting = (
        await session.scalars(
            select(PixelPuzzle.org_id).where(newsroom, PixelPuzzle.state == "queued").distinct()
        )
    ).all()
    for org in waiting:
        changed += await _activate_next(session, org)
    return changed


async def follow_schedule(session: AsyncSession, org_id: uuid.UUID) -> None:
    """Makes Pixel mystère follow a change of the current week's games: taken out, the drawing
    in play ends and gives its word, the laurels won staying; put back, the next one may start."""
    if await _on(session, org_id, "pixel"):
        await _activate_next(session, org_id)
        return
    playing = await session.scalar(
        select(PixelPuzzle)
        .where(PixelPuzzle.org_id == org_id, PixelPuzzle.state == "active")
        .with_for_update()
    )
    if playing is not None:
        await _finish(session, playing)


# Wordle: a word a day for each newsroom, six tries for each member; always on, whatever the
# week's games. The worker draws the word at midnight (`prepare_wordle_day`), or the first look at
# the game does if it has not yet; then it is kept. It stays on the server until the member's
# game is over. A word of level 4 or more gives whoever missed it six times a last chance: its
# letters in alphabetical order, and a seventh try, a win without laurels. Each member's chain of
# wins is counted from all their games (`wordle_streak`), and the ranking of the day from the
# games over; neither shows a letter of anyone's tries.

# The draw among the words left; the tests put a known one in its place.
wordle_choice: Callable[[Sequence[str]], str] = secrets.choice


async def _draw(session: AsyncSession, org_id: uuid.UUID, day: date) -> tuple[str, int | None]:
    """A word for the newsroom's `day`, and its level. The day the draw came in, a newsroom
    whose members had begun the game keeps the word every newsroom then shared, without a level,
    so that the tries already made keep their colours."""
    begun = await session.scalar(
        select(exists().where(WordleGame.org_id == org_id, WordleGame.day == day))
    )
    if begun:
        return wordle_answer(day), None
    lists = await wordle_lists.current(session)
    newsroom_level = await session.scalar(
        select(Organisation.wordle_level).where(Organisation.id == org_id)
    )
    assert newsroom_level is not None
    history = await session.execute(
        select(WordleDay.day, WordleDay.word).where(WordleDay.org_id == org_id)
    )
    word = wordle_pick(wordle_allowed(lists, newsroom_level), history.all(), day, wordle_choice)
    return word, wordle_level(lists, word)


async def _word_of_day(session: AsyncSession, org_id: uuid.UUID, day: date) -> WordleDay:
    """The newsroom's word of `day`, drawn now if it has none yet; several first looks at once
    still make a single draw. Once kept, neither the word nor its level change."""
    query = select(WordleDay).where(WordleDay.org_id == org_id, WordleDay.day == day)
    kept: WordleDay | None = await session.scalar(query)
    if kept is not None:
        return kept
    word, level = await _draw(session, org_id, day)
    await session.execute(
        insert(WordleDay)
        .values(org_id=org_id, day=day, word=word, level=level, created_at=clock.now())
        .on_conflict_do_nothing()
    )
    drawn: WordleDay | None = await session.scalar(query.execution_options(populate_existing=True))
    assert drawn is not None
    return drawn


async def prepare_wordle_day(session: AsyncSession) -> int:
    """Draws today's word (Paris) of each newsroom that has none yet; returns how many."""
    day = _today()
    missing = (
        await session.scalars(
            select(Organisation.id)
            .where(
                Organisation.deleted_at.is_(None),
                ~exists().where(WordleDay.org_id == Organisation.id, WordleDay.day == day),
            )
            .order_by(Organisation.id)
        )
    ).all()
    for org_id in missing:
        await _word_of_day(session, org_id, day)
    return len(missing)


async def set_wordle_level(session: AsyncSession, org_id: uuid.UUID, level: int) -> None:
    """Sets the newsroom's Wordle level, which counts from tomorrow's word: today's is drawn
    first, on the level it had, if nobody has looked at the game yet today."""
    await _word_of_day(session, org_id, _today())
    await session.execute(
        update(Organisation).where(Organisation.id == org_id).values(wordle_level=level)
    )


async def _wordle_game(
    session: AsyncSession, member: Membership, day: date, *, lock: bool = False
) -> WordleGame | None:
    query = select(WordleGame).where(WordleGame.membership_id == member.id, WordleGame.day == day)
    if lock:
        query = query.with_for_update()
    game: WordleGame | None = await session.scalar(query)
    return game


async def _wordle_streaks(
    session: AsyncSession, member_ids: Iterable[uuid.UUID], day: date
) -> dict[uuid.UUID, WordleStreak]:
    """Each member's chain of wins on `day`, from all their games up to it."""
    days: dict[uuid.UUID, dict[date, str]] = {member_id: {} for member_id in member_ids}
    rows = await session.execute(
        select(WordleGame.membership_id, WordleGame.day, WordleGame.state).where(
            WordleGame.membership_id.in_(list(days)), WordleGame.day <= day
        )
    )
    for member_id, played, state in rows:
        days[member_id][played] = state
    return {member_id: wordle_streak(played, day) for member_id, played in days.items()}


async def wordle_unfinished(
    session: AsyncSession, members: Sequence[Membership], day: date
) -> list[tuple[Membership, int, WordleStreak]]:
    """Those of `members` whose game of `day` is not over: not begun, or begun and neither won
    nor lost. Each with the tries they made in it (0 when not begun) and their chain of wins,
    still the one of the evening before (the 18:00 reminder, services/notifications.py)."""
    if not members:
        return []
    games = {
        game.membership_id: game
        for game in await session.scalars(
            select(WordleGame).where(
                WordleGame.membership_id.in_([member.id for member in members]),
                WordleGame.day == day,
            )
        )
    }
    left = [m for m in members if m.id not in games or games[m.id].state == "playing"]
    if not left:
        return []
    streaks = await _wordle_streaks(session, [member.id for member in left], day)
    return [
        (member, len(games[member.id].guesses) if member.id in games else 0, streaks[member.id])
        for member in left
    ]


async def _wordle_view(
    session: AsyncSession, member: Membership, game: WordleGame | None, today: WordleDay
) -> dict[str, Any]:
    """The member's game of the day, their chain of wins, and the ranking of the day: the
    newsroom's active members whose game is over, with how many tries it took them."""
    guesses = list(game.guesses) if game else []
    state = game.state if game else "playing"
    # Six tries missed and the game still on: the last chance, which only a word of level 4 or
    # more gives.
    last_chance = state == "playing" and len(guesses) == WORDLE_TRIES
    over = (
        await session.execute(
            select(WordleGame, Membership)
            .join(Membership, Membership.id == WordleGame.membership_id)
            .where(
                WordleGame.org_id == member.org_id,
                WordleGame.day == today.day,
                WordleGame.state != "playing",
                Membership.status == "active",
            )
        )
    ).all()
    players = {someone.id: someone for _, someone in over}
    ranked = rank_wordle(
        WordleResult(
            done.membership_id,
            done.state == "won",
            len(done.guesses),
            done.finished_at or done.created_at,
        )
        for done, _ in over
    )
    streaks = await _wordle_streaks(session, {member.id, *players}, today.day)
    mine = streaks[member.id]
    return {
        "day": today.day,
        "state": state,
        "level": today.level,
        "tries": [{"word": word, "marks": wordle_marks(word, today.word)} for word in guesses],
        "tries_left": 1 if last_chance else max(WORDLE_TRIES - len(guesses), 0),
        "hint": wordle_hint(today.word) if last_chance else None,
        "laurels": game.laurels if game else None,
        "streak_bonus": game.streak_bonus if game else None,
        "doubled": game.doubled if game else False,
        "solution": today.word if state != "playing" else None,
        "streak": {"current": mine.current, "joker": mine.joker},
        "ranking": [
            {
                "member": players[result.member_id],
                "rank": rank,
                "state": "won" if result.won else "lost",
                "tries": result.tries,
                "streak": streaks[result.member_id].current,
                "is_me": result.member_id == member.id,
            }
            for rank, result in ranked
        ],
    }


async def wordle_status(session: AsyncSession, member: Membership) -> dict[str, Any]:
    day = _today()
    today = await _word_of_day(session, member.org_id, day)
    return await _wordle_view(session, member, await _wordle_game(session, member, day), today)


async def _pay_wordle(session: AsyncSession, member: Membership, game: WordleGame) -> None:
    """Pays a game just won, in two lines of the ledger: what its tries are worth, then the
    chain's bonus, the day's win counted in the chain. Found at the last chance: a win for the
    chain all the same, but neither a gain nor a bonus, and nothing for the ledger, which takes
    no gain of 0."""
    tries = len(game.guesses)
    chain = (await _wordle_streaks(session, [member.id], game.day))[member.id]
    game.laurels = wordle_gain(tries)
    game.streak_bonus = chain.bonus if tries <= WORDLE_TRIES else 0
    day = game.day.isoformat()
    if game.laurels > 0:
        await ledger.append(session, member.id, minigame(game.laurels), reason=f"wordle:{day}")
        # A « Wordle doublé » of la roue de la fortune pays the tries' laurels once more.
        holder = await ledger.lock_member(session, member.id)
        if holder.wordle_doubles > 0:
            holder.wordle_doubles -= 1
            game.doubled = True
            await ledger.append(
                session, member.id, wheel_laurels(game.laurels), reason=f"wheel-wordle:{day}"
            )
    if game.streak_bonus > 0:
        await ledger.append(
            session, member.id, minigame(game.streak_bonus), reason=f"wordle-streak:{day}"
        )


async def wordle_guess(session: AsyncSession, member: Membership, text: str) -> dict[str, Any]:
    """One try at the newsroom's word of the day: validated, marked, kept. A try is one of the
    word file's guesses, or the word of the day itself, and not a word the game already has.
    The game of the day is created by the first try; the win is paid at once, once, as no try is
    taken after the game is over. The sixth try missed ends it, unless the word gives a last
    chance (`wordle_tries`): then the seventh does, and finding the word there is a win that
    pays nothing. The time a game ends is kept for the ranking of the day."""
    # One try at a time per member, so two taps cannot take a try too many or pay twice.
    await session.execute(select(Membership.id).where(Membership.id == member.id).with_for_update())
    day = _today()
    today = await _word_of_day(session, member.org_id, day)
    lists = await wordle_lists.current(session)
    word = wordle_word(text, lists.guesses, today.word)
    if word is None:
        raise AppError("validation_error", {"word": "unknown_word"})
    game = await _wordle_game(session, member, day, lock=True)
    if game is None:
        game = WordleGame(
            org_id=member.org_id, membership_id=member.id, day=day, guesses=[], state="playing"
        )
        session.add(game)
    if game.state != "playing":
        raise AppError("wordle_over")
    # A word tried again costs nothing: often a try kept whose answer never came back, which the
    # member types once more. Under the lock, a second send sees the first.
    if word in game.guesses:
        raise AppError("validation_error", {"word": "already_tried"})
    game.guesses = [*game.guesses, word]
    if word == today.word:
        game.state = "won"
    elif len(game.guesses) >= wordle_tries(today.level):
        game.state = "lost"
    if game.state != "playing":
        game.finished_at = clock.now()
    # Written before the chain is counted, which takes the day's win.
    await session.flush()
    if game.state == "won":
        await _pay_wordle(session, member, game)
        await session.flush()
    return await _wordle_view(session, member, game, today)
