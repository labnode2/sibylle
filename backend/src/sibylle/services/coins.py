"""Coins (research.md J6): Monday's conversion of gold laurels, purchases, what the bets of a closed
season bring, and the good news, Monday's and a season's end's."""

import uuid
from collections.abc import Collection
from dataclasses import dataclass
from datetime import date, datetime

from sqlalchemy import func, select, true
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from sibylle import clock
from sibylle.api.errors import AppError
from sibylle.db.models import Bet, CoinEntry, Membership, Organisation, Season, Trophy
from sibylle.domain.coins import CoinKind, gold, weekly_amount
from sibylle.domain.seasons import week_bounds, week_start
from sibylle.realtime import bus
from sibylle.services import ledger, seasons


async def in_play(
    session: AsyncSession, membership_ids: Collection[uuid.UUID]
) -> dict[uuid.UUID, int]:
    """Each member's stakes on pronos not settled yet. A stake replaced by a new date on an
    open-ended prono no longer counts: it can only be lost, or refunded by a cancellation. Nor
    does a stake of a closed season: it counted in that season's gold laurels, and the bet now
    pays in coins."""
    if not membership_ids:
        return {}
    rows = await session.execute(
        select(Bet.membership_id, func.sum(Bet.stake))
        .where(
            Bet.membership_id.in_(membership_ids),
            Bet.superseded_at.is_(None),
            Bet.outcome == "pending",
            Bet.in_coins.is_(False),
        )
        .group_by(Bet.membership_id)
    )
    return {member_id: int(total) for member_id, total in rows}


async def in_play_of(session: AsyncSession, member: Membership) -> int:
    return (await in_play(session, [member.id])).get(member.id, 0)


async def append(
    session: AsyncSession,
    membership_id: uuid.UUID,
    kind: CoinKind,
    amount: int,
    *,
    item_key: str | None = None,
) -> CoinEntry:
    """Writes one entry and moves the member's coins in the same transaction."""
    member = await ledger.lock_member(session, membership_id)
    entry = CoinEntry(
        org_id=member.org_id,
        membership_id=member.id,
        kind=kind.value,
        amount=amount,
        item_key=item_key,
    )
    session.add(entry)
    member.coins += amount
    await session.flush()
    return entry


async def settle_bet(
    session: AsyncSession,
    membership_id: uuid.UUID,
    amount: int,
    *,
    laurel_kind: str | None,
    prono_id: uuid.UUID,
    bet_id: uuid.UUID,
    settlement_id: uuid.UUID,
) -> CoinEntry | None:
    """What a settlement moves for a bet of a closed season, in coins rather than laurels: a
    gain or a stake given back (`amount` > 0), or what a correction takes back (< 0), never
    more than the member has left. Nothing is written when nothing moves."""
    member = await ledger.lock_member(session, membership_id)
    if amount < 0:
        amount = -min(-amount, member.coins)
    if not amount:
        return None
    entry = CoinEntry(
        org_id=member.org_id,
        membership_id=member.id,
        kind=(CoinKind.PRONO if amount > 0 else CoinKind.REVERSAL).value,
        amount=amount,
        prono_id=prono_id,
        bet_id=bet_id,
        settlement_id=settlement_id,
        laurel_kind=laurel_kind,
    )
    session.add(entry)
    member.coins += amount
    await session.flush()
    # The header reloads the member's counters on this event, coins included.
    await bus.publish(
        session,
        "balance.changed",
        {
            "org_id": str(member.org_id),
            "balance": member.balance,
            "season_score": member.season_score,
        },
        topics=[f"me:{member.account_id}"],
    )
    return entry


async def grant_week(
    session: AsyncSession,
    *,
    org_id: uuid.UUID | None = None,
    arrived_before: datetime | None = None,
) -> int:
    """Turns the gold laurels of each active member into as many coins, once per week; returns
    how many members were converted. Members who arrived after Monday 00:00 wait for the next
    Monday. A member locked by a settlement is skipped, never waited for: the next run gets them.
    A newsroom whose season is over waits for its closure (services/seasons.py), which runs in the
    same minute when a season ends on a Monday: the week then converts the new season's laurels,
    not the ones the closure has just turned into coins.

    `org_id` keeps one newsroom, and `arrived_before` moves the arrival limit: the demo seed
    converts its brand-new members straight away.
    """
    now = clock.now()
    week = week_start(now)
    monday, _ = week_bounds(now)
    newsroom = Membership.org_id == org_id if org_id is not None else true()
    converted = select(CoinEntry.id).where(
        CoinEntry.membership_id == Membership.id, CoinEntry.week_start == week
    )
    members = (
        await session.scalars(
            select(Membership)
            .join(Organisation, Organisation.id == Membership.org_id)
            .where(
                Membership.status == "active",
                Membership.joined_at < (arrived_before or monday),
                Organisation.deleted_at.is_(None),
                newsroom,
                ~converted.exists(),
                ~seasons.closure_due(),
            )
            .order_by(Membership.id)
            .with_for_update(of=Membership, skip_locked=True)
            .execution_options(populate_existing=True)
        )
    ).all()
    stakes = await in_play(session, [member.id for member in members])
    done = 0
    for member in members:
        member_gold = gold(member.balance, stakes.get(member.id, 0))
        amount = weekly_amount(member_gold)
        # A conversion at 0 coins is written too, so that the member is not looked at again.
        written = await session.scalar(
            insert(CoinEntry)
            .values(
                org_id=member.org_id,
                membership_id=member.id,
                kind=CoinKind.WEEKLY.value,
                amount=amount,
                week_start=week,
                gold=member_gold,
            )
            .on_conflict_do_nothing(index_elements=["membership_id", "week_start"])
            .returning(CoinEntry.id)
        )
        if written is None:
            continue
        done += 1
        member.coins += amount
        if amount:
            await bus.publish(
                session,
                "coins.granted",
                {
                    "org_id": str(member.org_id),
                    "week_start": week.isoformat(),
                    "amount": amount,
                    "coins": member.coins,
                },
                topics=[f"me:{member.account_id}"],
            )
    await session.flush()
    return done


async def unannounced(session: AsyncSession, member: Membership) -> CoinEntry | None:
    """The latest conversion that brought coins and that the member was not told about yet."""
    query = select(CoinEntry).where(
        CoinEntry.membership_id == member.id,
        CoinEntry.kind == CoinKind.WEEKLY.value,
        CoinEntry.amount > 0,
    )
    if member.coins_seen_week is not None:
        query = query.where(CoinEntry.week_start > member.coins_seen_week)
    entry: CoinEntry | None = await session.scalar(
        query.order_by(CoinEntry.week_start.desc()).limit(1)
    )
    return entry


async def mark_seen(session: AsyncSession, member: Membership, week: date) -> None:
    """The good news of that week, and of the weeks before, will not show again."""
    if week.weekday() != 0:
        raise AppError("validation_error", {"week_start": "not_monday"})
    if week > week_start(clock.now()):
        raise AppError("validation_error", {"week_start": "in_future"})
    if member.coins_seen_week is None or member.coins_seen_week < week:
        member.coins_seen_week = week
        await session.flush()


@dataclass(frozen=True)
class SeasonNews:
    """A season's end, for one member: the gold laurels it ended with, the coins they became and,
    when the member played in it, the trophy engraved with them and how many got one."""

    season: Season
    gold: int
    amount: int
    trophy: Trophy | None
    players: int


async def season_news(session: AsyncSession, member: Membership) -> SeasonNews | None:
    """The latest season's end the member was not told about yet."""
    query = (
        select(CoinEntry, Season)
        .join(Season, Season.id == CoinEntry.season_id)
        .where(CoinEntry.membership_id == member.id, CoinEntry.kind == CoinKind.SEASON.value)
    )
    if member.season_seen_id is not None:
        seen = select(Season.starts_at).where(Season.id == member.season_seen_id)
        query = query.where(Season.starts_at > seen.scalar_subquery())
    row = (await session.execute(query.order_by(Season.starts_at.desc()).limit(1))).first()
    if row is None:
        return None
    entry, season = row
    trophy = await session.scalar(
        select(Trophy).where(Trophy.membership_id == member.id, Trophy.season_id == season.id)
    )
    players = 0
    if trophy is not None:
        players = int(
            await session.scalar(
                select(func.count())
                .select_from(Trophy)
                .join(Membership, Membership.id == Trophy.membership_id)
                .where(Membership.org_id == member.org_id, Trophy.season_id == season.id)
            )
            or 0
        )
    return SeasonNews(
        season=season,
        gold=entry.gold if entry.gold is not None else entry.amount,
        amount=entry.amount,
        trophy=trophy,
        players=players,
    )


async def mark_season_seen(session: AsyncSession, member: Membership, year: int, name: str) -> None:
    """The news of that season's end, and of the seasons before, will not show again."""
    season = await session.scalar(select(Season).where(Season.year == year, Season.name == name))
    if season is None:
        raise AppError("validation_error", {"season": "unknown"})
    if season.ends_at > clock.now():
        raise AppError("validation_error", {"season": "not_over"})
    if member.season_seen_id is not None:
        seen = await session.get(Season, member.season_seen_id)
        if seen is not None and seen.starts_at >= season.starts_at:
            return
    member.season_seen_id = season.id
    await session.flush()
