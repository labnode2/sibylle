"""The games of the week: the ball's race (US9), Pixel mystère (US10) and their planning (US12);
Wordle, and its level, set with the planning; la roue de la fortune, every day."""

import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from sibylle.api.deps import CurrentMember, Db, require
from sibylle.api.errors import AppError
from sibylle.api.schemas import (
    Games,
    GameSchedule,
    GamesIn,
    PixelGuessIn,
    PixelGuessOut,
    PixelMuseumItem,
    PixelPuzzleIn,
    PixelPuzzlePatch,
    PixelQueueItem,
    PixelStatus,
    RunFinished,
    RunFinishIn,
    RunStarted,
    WheelForce,
    WheelSpinOut,
    WheelStatus,
    WordleGuessIn,
    WordleLevelIn,
    WordleStatus,
)
from sibylle.config import get_settings
from sibylle.db.models import Membership
from sibylle.domain.permissions import Action
from sibylle.services import game_schedule, minigames, wheel

router = APIRouter(prefix="/orgs/{org_id}/games", tags=["games"])

Planner = Annotated[Membership, Depends(require(Action.SCHEDULE_GAMES))]


def _wheel_shown() -> None:
    """La roue de la fortune answers 404 while FEATURE_WHEEL hides it (config.py)."""
    if not get_settings().feature_wheel:
        raise AppError("not_found")


WheelShown = Depends(_wheel_shown)


@router.get("")
async def get_games(org_id: uuid.UUID, member: CurrentMember, session: Db) -> Games:
    return Games.model_validate(await minigames.games(session, member))


@router.post("/runner/runs", status_code=201)
async def start_run(org_id: uuid.UUID, member: CurrentMember, session: Db) -> RunStarted:
    run = await minigames.start_run(session, member)
    return RunStarted(run_id=run.id, seed=run.seed)


@router.post("/runner/runs/{run_id}/finish")
async def finish_run(
    org_id: uuid.UUID, run_id: uuid.UUID, body: RunFinishIn, member: CurrentMember, session: Db
) -> RunFinished:
    result = await minigames.finish_run(session, member, run_id, body.score, body.duration_ms)
    return RunFinished.model_validate(result)


@router.get("/wordle")
async def get_wordle(org_id: uuid.UUID, member: CurrentMember, session: Db) -> WordleStatus:
    return WordleStatus.model_validate(await minigames.wordle_status(session, member))


@router.post("/wordle/guesses")
async def wordle_guess(
    org_id: uuid.UUID, body: WordleGuessIn, member: CurrentMember, session: Db
) -> WordleStatus:
    return WordleStatus.model_validate(await minigames.wordle_guess(session, member, body.word))


@router.get("/pixel")
async def get_pixel(org_id: uuid.UUID, member: CurrentMember, session: Db) -> PixelStatus | None:
    status = await minigames.pixel_status(session, member)
    return PixelStatus.model_validate(status) if status else None


@router.post("/pixel/guesses")
async def guess(
    org_id: uuid.UUID, body: PixelGuessIn, member: CurrentMember, session: Db
) -> PixelGuessOut:
    return PixelGuessOut.model_validate(await minigames.guess(session, member, body.word))


@router.get("/pixel/museum")
async def get_museum(
    org_id: uuid.UUID, member: CurrentMember, session: Db
) -> list[PixelMuseumItem]:
    return [
        PixelMuseumItem.model_validate(item) for item in await minigames.museum(session, member)
    ]


@router.get("/pixel/puzzles")
async def get_queue(org_id: uuid.UUID, member: CurrentMember, session: Db) -> list[PixelQueueItem]:
    return [PixelQueueItem.model_validate(item) for item in await minigames.queue(session, member)]


@router.post("/pixel/puzzles", status_code=201)
async def post_puzzle(
    org_id: uuid.UUID, body: PixelPuzzleIn, member: CurrentMember, session: Db
) -> PixelQueueItem:
    puzzle = await minigames.post_puzzle(
        session, member, body.drawing.model_dump(), body.word, body.other_words, body.description
    )
    mine = next(
        (item for item in await minigames.queue(session, member) if item["puzzle_id"] == puzzle.id),
        None,
    )
    if mine is None:
        raise AppError("not_found")
    return PixelQueueItem.model_validate(mine)


@router.patch("/pixel/puzzles/{puzzle_id}")
async def edit_puzzle(
    org_id: uuid.UUID,
    puzzle_id: uuid.UUID,
    body: PixelPuzzlePatch,
    member: CurrentMember,
    session: Db,
) -> PixelQueueItem:
    """Its author changes a drawing: any field while it waits, only the description in play."""
    changes = body.model_dump(exclude_unset=True)
    puzzle = await minigames.edit_puzzle(session, member, puzzle_id, changes)
    return PixelQueueItem.model_validate(minigames.queue_item(puzzle, member, member))


async def _schedule(session: AsyncSession, editor: Membership) -> GameSchedule:
    return GameSchedule.model_validate(await game_schedule.schedule(session, editor.org_id))


@router.get("/schedule")
async def get_schedule(org_id: uuid.UUID, editor: Planner, session: Db) -> GameSchedule:
    return await _schedule(session, editor)


@router.put("/schedule/default")
async def put_ordinary_week(
    org_id: uuid.UUID, body: GamesIn, editor: Planner, session: Db
) -> GameSchedule:
    await game_schedule.set_ordinary(session, editor.org_id, body.games)
    return await _schedule(session, editor)


@router.put("/schedule/weeks/{week_start}")
async def put_week(
    org_id: uuid.UUID, week_start: date, body: GamesIn, editor: Planner, session: Db
) -> GameSchedule:
    if await game_schedule.plan_week(session, editor.org_id, week_start, body.games):
        await minigames.follow_schedule(session, editor.org_id)
    return await _schedule(session, editor)


@router.delete("/schedule/weeks/{week_start}")
async def delete_week(
    org_id: uuid.UUID, week_start: date, editor: Planner, session: Db
) -> GameSchedule:
    await game_schedule.unplan_week(session, editor.org_id, week_start)
    return await _schedule(session, editor)


@router.put("/wordle/level")
async def put_wordle_level(
    org_id: uuid.UUID, body: WordleLevelIn, editor: Planner, session: Db
) -> GameSchedule:
    await minigames.set_wordle_level(session, editor.org_id, body.level)
    return await _schedule(session, editor)


@router.get("/wheel", dependencies=[WheelShown])
async def get_wheel(org_id: uuid.UUID, member: CurrentMember, session: Db) -> WheelStatus:
    return WheelStatus.model_validate(await wheel.status(session, member))


@router.post("/wheel/spins", status_code=201, dependencies=[WheelShown])
async def spin_wheel(org_id: uuid.UUID, member: CurrentMember, session: Db) -> WheelSpinOut:
    return WheelSpinOut.model_validate(await wheel.spin(session, member))


# In development only: what every spin gives, chosen on the wheel's page.
@router.get("/wheel/force", dependencies=[WheelShown])
async def get_wheel_force(org_id: uuid.UUID, member: CurrentMember) -> WheelForce:
    return WheelForce.model_validate({"outcome": wheel.forced_always()})


@router.put("/wheel/force", dependencies=[WheelShown])
async def put_wheel_force(org_id: uuid.UUID, body: WheelForce, member: CurrentMember) -> WheelForce:
    wheel.force_always(body.outcome)
    return WheelForce.model_validate({"outcome": wheel.forced_always()})
