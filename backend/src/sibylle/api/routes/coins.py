"""Coins: the news of Monday's conversion, and of a season's end, until the member has seen it."""

import uuid
from typing import Literal, cast

from fastapi import APIRouter

from sibylle.api.deps import CurrentMember, Db
from sibylle.api.schemas import (
    SeasonCoins,
    SeasonEndTrophy,
    SeasonRef,
    WeeklyCoins,
    WeeklySeenIn,
)
from sibylle.services import coins

router = APIRouter(prefix="/orgs/{org_id}/coins", tags=["coins"])

SeasonName = Literal["spring", "summer", "autumn", "winter"]


@router.get("/weekly")
async def get_weekly(org_id: uuid.UUID, member: CurrentMember, session: Db) -> WeeklyCoins | None:
    entry = await coins.unannounced(session, member)
    return WeeklyCoins.model_validate(entry) if entry else None


@router.post("/weekly/seen", status_code=204)
async def weekly_seen(
    org_id: uuid.UUID, body: WeeklySeenIn, member: CurrentMember, session: Db
) -> None:
    await coins.mark_seen(session, member, body.week_start)


@router.get("/season")
async def get_season(org_id: uuid.UUID, member: CurrentMember, session: Db) -> SeasonCoins | None:
    news = await coins.season_news(session, member)
    if news is None:
        return None
    trophy = news.trophy
    return SeasonCoins(
        season=SeasonRef(year=news.season.year, name=cast(SeasonName, news.season.name)),
        gold=news.gold,
        amount=news.amount,
        trophy=SeasonEndTrophy(rank=trophy.rank, podium=trophy.podium, players=news.players)
        if trophy
        else None,
    )


@router.post("/season/seen", status_code=204)
async def season_seen(
    org_id: uuid.UUID, body: SeasonRef, member: CurrentMember, session: Db
) -> None:
    await coins.mark_season_seen(session, member, body.year, body.name)
