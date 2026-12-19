"""Reactions under a prono or under a brief, the same way under both (research.md J21): any
emoji, once per member. The screens follow them through the prono's or the brief's topic
(`reaction.changed`) and read them again, since `my_reactions` and `reactors` depend on the
reader."""

from collections import defaultdict
from typing import Any

from sqlalchemy import ColumnElement, delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from sibylle import clock
from sibylle.api.errors import AppError
from sibylle.db.models import Brief, Membership, Prono, Reaction
from sibylle.domain import reactions as rules
from sibylle.realtime import bus

Subject = Prono | Brief


def _kind(subject: Subject) -> str:
    return "prono" if isinstance(subject, Prono) else "brief"


def _under(subject: Subject) -> ColumnElement[bool]:
    """Its reactions, as a condition on `Reaction`."""
    column = Reaction.prono_id if isinstance(subject, Prono) else Reaction.brief_id
    return column == subject.id


async def counts(session: AsyncSession, subject: Subject) -> dict[str, int]:
    """How many members gave each emoji, in the order the emojis were first given."""
    rows = await session.execute(
        select(Reaction.emoji, func.count())
        .where(_under(subject))
        .group_by(Reaction.emoji)
        .order_by(func.min(Reaction.created_at), Reaction.emoji)
    )
    return {emoji: int(count) for emoji, count in rows}


async def view(session: AsyncSession, member: Membership, subject: Subject) -> dict[str, Any]:
    """What a screen shows: each emoji and how many gave it, in the order first given; the
    member's own; and, for each, the pseudos of the others who gave it, in the order given."""
    rows = await session.execute(
        select(Reaction.emoji, Reaction.membership_id, Membership.pseudo)
        .join(Membership, Membership.id == Reaction.membership_id)
        .where(_under(subject))
        .order_by(Reaction.created_at, Reaction.id)
    )
    given: dict[str, int] = {}
    mine: set[str] = set()
    others: dict[str, list[str]] = defaultdict(list)
    for emoji, membership_id, pseudo in rows:
        given[emoji] = given.get(emoji, 0) + 1
        if membership_id == member.id:
            mine.add(emoji)
        else:
            others[emoji].append(pseudo)
    return {
        "reactions": given,
        "my_reactions": [emoji for emoji in given if emoji in mine],
        "reactors": {emoji: others[emoji] for emoji in given},
    }


async def react(
    session: AsyncSession, member: Membership, subject: Subject, emoji: str, *, on: bool
) -> None:
    """Adds (`on`) or takes back the member's reaction with `emoji`; doing it twice changes
    nothing. To add one, the caller holds the subject locked, so that two new emojis at once
    cannot pass the limit together."""
    if not rules.is_emoji(emoji):
        raise AppError("validation_error", {"emoji": "not_an_emoji"})
    kind = _kind(subject)
    if on:
        if not rules.may_add(emoji, await counts(session, subject)):
            raise AppError("too_many_reactions")
        await session.execute(
            insert(Reaction)
            .values(
                **{f"{kind}_id": subject.id},
                membership_id=member.id,
                emoji=emoji,
                created_at=clock.now(),
            )
            .on_conflict_do_nothing()
        )
    else:
        await session.execute(
            delete(Reaction).where(
                _under(subject), Reaction.membership_id == member.id, Reaction.emoji == emoji
            )
        )
    await bus.publish(
        session,
        "reaction.changed",
        {f"{kind}_id": str(subject.id), "reactions": await counts(session, subject)},
        topics=[f"{kind}:{subject.id}"],
    )
