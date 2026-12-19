"""La une: the blocks of the front page, in the order of the spec (FR-080)."""

from collections import defaultdict
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from sibylle.db.models import Bet, Membership, Organisation, Prono, PronoOption
from sibylle.domain.leaderboard import Metric, Period
from sibylle.domain.lifecycle import State
from sibylle.domain.permissions import Action, can
from sibylle.services import briefs, leaderboard, pronos, streaks
from sibylle.services.orgs import public_member

# The headline, then the stories beside the games and in « En bref ».
STORIES_LIMIT = 12
RESULTS_LIMIT = 3
# Five on a computer; a phone shows the first three.
TOP = 5


async def _latest_results(session: AsyncSession, member: Membership) -> list[dict[str, Any]]:
    resolved = list(
        (
            await session.scalars(
                select(Prono)
                .where(pronos.visible_to(member), Prono.state == State.RESOLVED.value)
                .order_by(Prono.resolved_at.desc(), Prono.id)
                .limit(RESULTS_LIMIT)
            )
        ).all()
    )
    ids = [p.id for p in resolved]
    options: dict[Any, list[PronoOption]] = defaultdict(list)
    for option in (
        await session.scalars(select(PronoOption).where(PronoOption.prono_id.in_(ids)))
    ).all():
        options[option.prono_id].append(option)
    mine = {
        bet.prono_id: bet
        for bet in (
            await session.scalars(
                select(Bet).where(
                    Bet.prono_id.in_(ids),
                    Bet.membership_id == member.id,
                    Bet.superseded_at.is_(None),
                )
            )
        ).all()
    }
    return [
        {
            "prono": summary,
            "result": pronos.result_label(prono, options[prono.id]),
            "resolved_at": prono.resolved_at,
            "my_outcome": mine[prono.id].outcome if prono.id in mine else None,
            "my_payout": mine[prono.id].payout if prono.id in mine else None,
            "my_in_coins": mine[prono.id].in_coins if prono.id in mine else None,
        }
        for prono, summary in zip(resolved, await pronos.summaries(session, resolved), strict=True)
    ]


async def _leaderboard_top(
    session: AsyncSession, member: Membership
) -> tuple[str, list[dict[str, Any]]]:
    """The first five by gold laurels, as in the full ranking, then the member's own line when
    they are not among them."""
    board = await leaderboard.board(session, member.org_id, Metric.LAURELS, Period.ALL_TIME)
    lines = board.lines[:TOP]
    if all(line.member.id != member.id for line in lines):
        lines += [line for line in board.lines[TOP:] if line.member.id == member.id]
    chains = await streaks.current(session, member.org_id)
    return board.period_label, [
        {
            "rank": line.rank,
            "member": public_member(line.member),
            "value": line.value,
            "is_me": line.member.id == member.id,
            "streak": chains.get(line.member.id, 0),
        }
        for line in lines
    ]


async def _stories(session: AsyncSession, member: Membership) -> list[dict[str, Any]]:
    """The open pronos and the briefs, the most recently published first: a brief has no end and
    leaves la une once newer stories push it off; a prono leaves it when its bets close."""
    published = func.coalesce(Prono.published_at, Prono.created_at)
    open_pronos = list(
        (
            await session.scalars(
                select(Prono)
                .where(pronos.visible_to(member), Prono.state == State.OPEN.value)
                .order_by(published.desc(), Prono.id.desc())
                .limit(STORIES_LIMIT + 1)
            )
        ).all()
    )
    latest_briefs, _ = await briefs.latest(session, member, limit=STORIES_LIMIT + 1)
    stories = [
        (
            prono.published_at or prono.created_at,
            prono.id,
            {"type": "prono", "prono": summary},
        )
        for prono, summary in zip(
            open_pronos, await pronos.with_shares(session, open_pronos), strict=True
        )
    ] + [
        (view["published_at"], view["id"], {"type": "brief", "brief": view})
        for view in await briefs.views(session, member, latest_briefs)
    ]
    stories.sort(key=lambda story: (story[0], story[1]), reverse=True)
    return [
        {**story, "published_at": published_at}
        for published_at, _, story in stories[: STORIES_LIMIT + 1]
    ]


async def front_page(session: AsyncSession, member: Membership) -> dict[str, Any]:
    org = await session.get(Organisation, member.org_id)
    assert org is not None
    stories = await _stories(session, member)
    open_count = await session.scalar(
        select(func.count())
        .select_from(Prono)
        .where(pronos.visible_to(member), Prono.state == State.OPEN.value)
    )
    to_designate = None
    if can(member.role, Action.DESIGNATE_RESULT):
        closed = list(
            (
                await session.scalars(
                    select(Prono)
                    .where(pronos.visible_to(member), Prono.state == State.CLOSED.value)
                    .order_by(Prono.closes_at, Prono.id)
                )
            ).all()
        )
        to_designate = await pronos.summaries(session, closed)
    period, top = await _leaderboard_top(session, member)
    return {
        "headline": stories[0] if stories else None,
        "stories": stories[1:],
        "open_count": open_count or 0,
        "to_designate": to_designate,
        "latest_results": await _latest_results(session, member),
        "leaderboard_top": top,
        "leaderboard_period": period,
        "editor_note": org.editor_note,
    }
