"""Closing a newsroom's season: trophies engraved with the gold laurels, those laurels turned into
as many coins, back to the starting balance.

A season closes as soon as it is over, whatever its pronos still wait for: from then on its laurels
no longer move. The stakes still in play count in the gold laurels engraved, as if given back;
each member's gold laurels become as many coins (`coin_entries` of kind `season`, a pop-up tells
them once: coins.season_news), and everyone starts the next season from the starting balance. A
bet of the season settled later pays in coins (`bets.in_coins`, results.py): its gain, its stake
given back by a cancellation, or what a correction takes back. The laurels of a bet settled
before the closure go to the season it was placed in (ledger.append), so that what is played in
the next season meanwhile stays out of the trophy and out of the reset.

A closure is one transaction that starts by writing its `season_closures` row: a second run (two
workers, a restart) stops at that row and pays nothing twice.
"""

import uuid
from datetime import datetime

from sqlalchemy import ColumnElement, and_, exists, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import InstrumentedAttribute

from sibylle import clock
from sibylle.db.models import (
    Bet,
    CoinEntry,
    LedgerEntry,
    Membership,
    Organisation,
    Season,
    SeasonClosure,
    Trophy,
)
from sibylle.domain.coins import CoinKind, season_amount
from sibylle.domain.leaderboard import on_podium, rank
from sibylle.domain.ledger import season_reset
from sibylle.domain.seasons import next_season, season_bounds, season_of
from sibylle.realtime import bus
from sibylle.services import ledger

# Members who keep a balance across seasons; an anonymized member has nobody to give it to.
_KEEPING = ("active", "left")


async def ensure_seasons(session: AsyncSession) -> None:
    """Adds the current and the next season to the table when they are missing.

    Only a missing one is inserted: an INSERT that gives way to its conflict still takes a number
    from the identity, a SMALLINT, and two a minute used it up in less than two weeks. From then
    on the closure failed before looking for a season to close (21 December 2026, revision 0052).
    """
    key = season_of(clock.now())
    for season in (key, next_season(key)):
        known = await session.scalar(
            select(Season.id).where(Season.year == season.year, Season.name == season.name)
        )
        if known is not None:
            continue
        starts_at, ends_at = season_bounds(season.year, season.name)
        await session.execute(
            insert(Season)
            .values(year=season.year, name=season.name, starts_at=starts_at, ends_at=ends_at)
            .on_conflict_do_nothing(index_elements=["year", "name"])
        )


def closure_due() -> ColumnElement[bool]:
    """The newsroom saw a season end and has not closed it yet, for a query on `Organisation`:
    what depends on the new season's balances (Monday's coins) waits for the closure."""
    closed = exists().where(
        SeasonClosure.org_id == Organisation.id, SeasonClosure.season_id == Season.id
    )
    return exists().where(
        Season.ends_at <= clock.now(), Season.ends_at > Organisation.created_at, ~closed
    )


async def due(
    session: AsyncSession, org_id: uuid.UUID | None = None
) -> list[tuple[uuid.UUID, int]]:
    """(newsroom, season) pairs to close: each newsroom's oldest season over (that it saw end)
    not closed yet. A newsroom with several waits for the next run for the later ones, so that
    they close in order. `org_id` keeps one newsroom only."""
    closed = exists().where(
        SeasonClosure.org_id == Organisation.id, SeasonClosure.season_id == Season.id
    )
    query = (
        select(Organisation.id, Season.id)
        .select_from(Organisation)
        .join(
            Season,
            and_(Season.ends_at <= clock.now(), Season.ends_at > Organisation.created_at),
        )
        .where(Organisation.deleted_at.is_(None), ~closed)
        .order_by(Season.starts_at, Organisation.id)
    )
    if org_id is not None:
        query = query.where(Organisation.id == org_id)
    pairs: list[tuple[uuid.UUID, int]] = []
    seen: set[uuid.UUID] = set()
    for org, season_id in await session.execute(query):
        if org not in seen:
            seen.add(org)
            pairs.append((org, season_id))
    return pairs


async def closed_bounds(
    session: AsyncSession, org_id: uuid.UUID
) -> list[tuple[datetime, datetime]]:
    """Start and end of each season the newsroom closed."""
    rows = await session.execute(
        select(Season.starts_at, Season.ends_at)
        .join(SeasonClosure, SeasonClosure.season_id == Season.id)
        .where(SeasonClosure.org_id == org_id)
    )
    return [(starts_at, ends_at) for starts_at, ends_at in rows]


async def _sums(
    session: AsyncSession, column: InstrumentedAttribute[int], where: ColumnElement[bool]
) -> dict[uuid.UUID, int]:
    """Each member's sum of a ledger column over the matching entries."""
    rows = await session.execute(
        select(LedgerEntry.membership_id, func.sum(column))
        .where(where)
        .group_by(LedgerEntry.membership_id)
    )
    return {member: int(total) for member, total in rows}


async def _green(session: AsyncSession, org_id: uuid.UUID, season: Season) -> dict[uuid.UUID, int]:
    """Each member's green laurels at the end of `season`: what the ledger gives up to that
    season. A member with no laurels up to that season (arrived after it) is missing."""
    up_to = and_(
        LedgerEntry.org_id == org_id,
        LedgerEntry.season_id.in_(select(Season.id).where(Season.starts_at <= season.starts_at)),
    )
    return await _sums(session, LedgerEntry.amount, up_to)


async def _in_play(
    session: AsyncSession, org_id: uuid.UUID, season: Season
) -> dict[uuid.UUID, int]:
    """Each member's stakes still in play at the end of `season`, on bets placed in it. A
    replaced stake does not count: it can only be lost, or given back by a cancellation."""
    rows = await session.execute(
        select(Bet.membership_id, func.sum(Bet.stake))
        .join(Membership, Membership.id == Bet.membership_id)
        .where(
            Membership.org_id == org_id,
            Bet.placed_at >= season.starts_at,
            Bet.placed_at < season.ends_at,
            Bet.outcome == "pending",
            Bet.superseded_at.is_(None),
        )
        .group_by(Bet.membership_id)
    )
    return {member: int(stakes) for member, stakes in rows}


async def close(session: AsyncSession, org_id: uuid.UUID, season_id: int) -> bool:
    """Closes one newsroom's season; False when it was already closed."""
    claimed = await session.scalar(
        insert(SeasonClosure)
        .values(org_id=org_id, season_id=season_id, closed_at=clock.now())
        .on_conflict_do_nothing()
        .returning(SeasonClosure.org_id)
    )
    if claimed is None:
        return False
    org = await session.get(Organisation, org_id)
    season = await session.get(Season, season_id)
    assert org is not None and season is not None
    # Locked in id order, like a settlement does, so that a prono settled at the same moment
    # cannot deadlock with the closure; then read in name order.
    locked = (
        await session.scalars(
            select(Membership.id)
            .where(Membership.org_id == org_id)
            .order_by(Membership.id)
            .with_for_update()
        )
    ).all()
    members = (
        await session.scalars(
            select(Membership)
            .where(Membership.id.in_(locked))
            .order_by(func.lower(Membership.pseudo), Membership.id)
        )
    ).all()

    # The trophy engraves the gold laurels at the end of the season: what the ledger gives up
    # to it (the bets placed in it and settled so far included), plus the stakes still in play,
    # counted as if given back.
    green = await _green(session, org_id, season)
    gold = dict(green)
    for member_id, stakes in (await _in_play(session, org_id, season)).items():
        gold[member_id] = gold.get(member_id, 0) + stakes
    # Who played: a bet placed in the season.
    bettors = set(
        (
            await session.scalars(
                select(Bet.membership_id)
                .join(Membership, Membership.id == Bet.membership_id)
                .where(
                    Membership.org_id == org_id,
                    Bet.placed_at >= season.starts_at,
                    Bet.placed_at < season.ends_at,
                )
            )
        ).all()
    )
    players = [(m, gold.get(m.id, 0)) for m in members if m.status in _KEEPING and m.id in bettors]
    for standing in rank(players):
        session.add(
            Trophy(
                membership_id=standing.key.id,
                season_id=season_id,
                score=standing.value,
                rank=standing.rank,
                podium=on_podium(standing.rank),
            )
        )
    # Those gold laurels become as many coins, for everyone who keeps a balance and had laurels by
    # the end of the season, whether they played or not, as on Mondays.
    for member in members:
        if member.status not in _KEEPING or member.id not in green:
            continue
        amount = season_amount(gold[member.id])
        session.add(
            CoinEntry(
                org_id=org_id,
                membership_id=member.id,
                kind=CoinKind.SEASON.value,
                amount=amount,
                gold=gold[member.id],
                season_id=season_id,
            )
        )
        member.coins += amount

    # Its laurels no longer move: the bets still waiting will pay in coins. Replaced bets too,
    # whose stake a cancellation gives back.
    await session.execute(
        update(Bet)
        .where(
            Bet.membership_id.in_(locked),
            Bet.placed_at >= season.starts_at,
            Bet.placed_at < season.ends_at,
            Bet.outcome == "pending",
        )
        .values(in_coins=True)
        .execution_options(synchronize_session=False)
    )

    current = await ledger.current_season_id(session)
    new_scores = await _sums(
        session,
        LedgerEntry.score_delta,
        and_(LedgerEntry.org_id == org_id, LedgerEntry.season_id == current),
    )
    for member in members:
        member.season_score = new_scores.get(member.id, 0)
    # Written before the resets: appending to the ledger reloads each member's row.
    await session.flush()
    # Everyone's green laurels back to the starting balance, in the next season: what was played
    # there meanwhile stays. A stake still in play is not kept: its bet now pays in coins.
    following = await ledger.season_id_of(session, next_season(season_of(season.starts_at)))
    for member in members:
        if member.status not in _KEEPING or member.id not in green:
            continue
        reset = season_reset(starting=org.starting_balance, current=green[member.id])
        if reset.amount:
            await ledger.append(session, member.id, reset, season_id=following)

    await bus.publish(
        session,
        "season.closed",
        {"season": {"year": season.year, "name": season.name}},
        topics=[f"org:{org_id}"],
    )
    return True
