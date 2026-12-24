"""Briefs (« brèves »): the newsroom's short articles, written by journalists and the editor, read
by everyone. Each takes its place on la une among the open pronos by its publication time, and
has its discussion and its reactions, as a prono does (services.discussion, services.reactions).
Before that it may be a draft, its author's alone, or scheduled: the writers see it, and the
worker publishes it at its time (`publish_due`)."""

import base64
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import and_, func, or_, select, tuple_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import InstrumentedAttribute

from sibylle import clock
from sibylle.api.errors import AppError
from sibylle.db.models import Brief, Membership, Message, Upload
from sibylle.domain.briefs import InvalidTime, InvalidTransition, State, plan
from sibylle.domain.permissions import Action, can
from sibylle.realtime import bus
from sibylle.services import notifications, reactions
from sibylle.services.orgs import public_member

# The fields a brief is written with, and edited by.
FIELDS = ("title", "subtitle", "description", "image_id", "layout")


def _may_write(member: Membership) -> bool:
    return can(member.role, Action.WRITE_BRIEF)


def visible_to(member: Membership) -> Any:
    """The newsroom's briefs the member may see: the published ones; for a writer, the
    scheduled ones and their own drafts too. Nobody else learns that a draft exists."""
    shown = Brief.state == State.PUBLISHED.value
    if _may_write(member):
        shown = or_(
            shown,
            Brief.state == State.SCHEDULED.value,
            and_(Brief.state == State.DRAFT.value, Brief.created_by == member.id),
        )
    return and_(Brief.org_id == member.org_id, shown)


def _text(value: str | None) -> str | None:
    """A subtitle or a text as kept: none rather than empty."""
    return (value or "").strip() or None


async def _check_image(
    session: AsyncSession, org_id: uuid.UUID, image_id: uuid.UUID | None
) -> None:
    if image_id is None:
        return
    upload = await session.get(Upload, image_id)
    if upload is None or upload.org_id != org_id:
        raise AppError("validation_error", {"image_id": "unknown"})


async def _announce(session: AsyncSession, brief: Brief, event: str) -> None:
    """La une and the lists of the newsroom take the change; one not published yet is told only
    to those who see it."""
    audience: str | list[uuid.UUID] = "all"
    if brief.state == State.DRAFT.value:
        audience = [brief.created_by]
    elif brief.state == State.SCHEDULED.value:
        audience = "journalists"
    await bus.publish(
        session,
        event,
        {"brief_id": str(brief.id)},
        topics=[f"org:{brief.org_id}"],
        audience=audience,
    )


def _move(brief: Brief, current: State | None, wanted: State, publish_at: datetime | None) -> None:
    """Puts a brief in its state, with the time it comes out or came out."""
    now = clock.now()
    try:
        brief.publish_at = plan(
            current,
            wanted,
            publish_at,
            now,
            kept_time=current is State.SCHEDULED and publish_at == brief.publish_at,
        )
    except InvalidTransition as error:
        raise AppError("invalid_state") from error
    except InvalidTime as error:
        raise AppError("validation_error", {"publish_at": error.code}) from error
    brief.state = wanted.value
    if wanted is State.PUBLISHED and current is not State.PUBLISHED:
        brief.published_at = now


async def _published(session: AsyncSession, brief: Brief) -> None:
    """A brief just came out: the screens take it, and whoever asked for it is notified."""
    author = await session.get(Membership, brief.created_by)
    assert author is not None
    await _announce(session, brief, "brief.published")
    await notifications.brief_published(session, brief, author)


async def get_brief(
    session: AsyncSession,
    member: Membership,
    brief_id: uuid.UUID,
    *,
    lock: bool = False,
    unpublished: bool = False,
) -> Brief:
    """A published brief; `unpublished`: one waiting for its time or a draft too, when the
    member may see it. Its discussion and its reactions only open once it is published."""
    query = select(Brief).where(Brief.id == brief_id, visible_to(member))
    if not unpublished:
        query = query.where(Brief.state == State.PUBLISHED.value)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    brief = await session.scalar(query)
    if brief is None:
        raise AppError("not_found")
    return brief


async def create_brief(session: AsyncSession, member: Membership, fields: dict[str, Any]) -> Brief:
    if not _may_write(member):
        raise AppError("forbidden")
    await _check_image(session, member.org_id, fields.get("image_id"))
    brief = Brief(
        org_id=member.org_id,
        title=fields["title"],
        subtitle=_text(fields.get("subtitle")),
        description=_text(fields.get("description")),
        image_id=fields.get("image_id"),
        layout=fields.get("layout") or "top",
        created_by=member.id,
    )
    state = State(fields.get("state") or State.PUBLISHED)
    _move(brief, None, state, fields.get("publish_at"))
    session.add(brief)
    await session.flush()
    if state is State.PUBLISHED:
        await _published(session, brief)
    else:
        await _announce(session, brief, "brief.edited")
    return brief


async def edit_brief(
    session: AsyncSession, member: Membership, brief_id: uuid.UUID, fields: dict[str, Any]
) -> Brief:
    """Changes only the fields sent; a published one keeps its place on la une (its publication
    time). One not published yet may be published, scheduled or, by its author, put back among
    their drafts."""
    if not _may_write(member):
        raise AppError("forbidden")
    brief = await get_brief(session, member, brief_id, lock=True, unpublished=True)
    # A title, a layout and a state are never cleared.
    for name in ("title", "layout", "state"):
        if name in fields and fields[name] is None:
            raise AppError("validation_error", {name: "missing"})
    if "image_id" in fields:
        await _check_image(session, member.org_id, fields["image_id"])
    for name in FIELDS:
        if name in fields:
            value = fields[name]
            setattr(brief, name, _text(value) if name in ("subtitle", "description") else value)
    before = State(brief.state)
    state = State(fields.get("state", before))
    if state is State.DRAFT and brief.created_by != member.id:
        # It would leave the hands of whoever puts it there.
        raise AppError("forbidden")
    if before is State.SCHEDULED and state is State.DRAFT:
        # Before it becomes its author's alone: the other writers' lists drop it.
        await _announce(session, brief, "brief.edited")
    _move(brief, before, state, fields.get("publish_at", brief.publish_at))
    await session.flush()
    if state is State.PUBLISHED and before is not State.PUBLISHED:
        await _published(session, brief)
    else:
        await _announce(session, brief, "brief.edited")
    return brief


async def publish_due(session: AsyncSession) -> int:
    """Publishes the scheduled briefs whose time has come, the earliest first; returns how
    many."""
    due = (
        await session.scalars(
            select(Brief)
            .where(Brief.state == State.SCHEDULED.value, Brief.publish_at <= clock.now())
            .order_by(Brief.publish_at, Brief.id)
            .with_for_update(skip_locked=True)
        )
    ).all()
    for brief in due:
        _move(brief, State.SCHEDULED, State.PUBLISHED, None)
        await session.flush()
        await _published(session, brief)
    return len(due)


async def delete_brief(session: AsyncSession, member: Membership, brief_id: uuid.UUID) -> None:
    if not _may_write(member):
        raise AppError("forbidden")
    brief = await get_brief(session, member, brief_id, lock=True, unpublished=True)
    await _announce(session, brief, "brief.deleted")
    await session.delete(brief)
    await session.flush()


# What each list is sorted by.
_ORDER: dict[State, InstrumentedAttribute[Any]] = {
    State.DRAFT: Brief.updated_at,
    State.SCHEDULED: Brief.publish_at,
    State.PUBLISHED: Brief.published_at,
}


def _encode_cursor(at: datetime, brief: Brief) -> str:
    raw = f"{at.isoformat()}|{brief.id}"
    return base64.urlsafe_b64encode(raw.encode()).decode()


def _decode_cursor(cursor: str) -> tuple[datetime, uuid.UUID]:
    try:
        at, brief_id = base64.urlsafe_b64decode(cursor.encode()).decode().split("|")
        return datetime.fromisoformat(at), uuid.UUID(brief_id)
    except (ValueError, UnicodeDecodeError) as error:
        raise AppError("validation_error", {"cursor": "invalid"}) from error


async def latest(
    session: AsyncSession,
    member: Membership,
    *,
    state: State = State.PUBLISHED,
    cursor: str | None = None,
    limit: int,
) -> tuple[list[Brief], str | None]:
    """The newsroom's published briefs, the most recent first; or, for a writer, the scheduled
    ones, the next to come out first, or their own drafts, the last changed first."""
    if state is not State.PUBLISHED and not _may_write(member):
        raise AppError("forbidden")
    column = _ORDER[state]
    rising = state is State.SCHEDULED
    query = select(Brief).where(visible_to(member), Brief.state == state.value)
    if cursor:
        after = _decode_cursor(cursor)
        place = tuple_(column, Brief.id)
        query = query.where(place > after if rising else place < after)
    order = (column.asc(), Brief.id.asc()) if rising else (column.desc(), Brief.id.desc())
    rows = (await session.scalars(query.order_by(*order).limit(limit + 1))).all()
    page = list(rows[:limit])
    if len(rows) <= limit:
        return page, None
    return page, _encode_cursor(getattr(page[-1], column.key), page[-1])


async def views(
    session: AsyncSession, member: Membership, briefs: list[Brief]
) -> list[dict[str, Any]]:
    """What the screens show of several briefs, with their author and their number of
    messages."""
    if not briefs:
        return []
    counts: dict[uuid.UUID, int] = {
        brief_id: count
        for brief_id, count in await session.execute(
            select(Message.brief_id, func.count())
            .where(Message.brief_id.in_([b.id for b in briefs]))
            .group_by(Message.brief_id)
        )
        if brief_id is not None
    }
    authors = {
        m.id: m
        for m in (
            await session.scalars(
                select(Membership).where(Membership.id.in_({b.created_by for b in briefs}))
            )
        ).all()
    }
    writer = _may_write(member)
    return [
        {
            "id": b.id,
            "title": b.title,
            "subtitle": b.subtitle,
            "description": b.description,
            "layout": b.layout,
            "image_id": b.image_id,
            "image_url": f"/api/orgs/{b.org_id}/uploads/{b.image_id}" if b.image_id else None,
            "created_by": public_member(authors[b.created_by]),
            "state": b.state,
            "publish_at": b.publish_at,
            "published_at": b.published_at,
            "updated_at": b.updated_at,
            "message_count": counts.get(b.id, 0),
            "can_edit": writer,
        }
        for b in briefs
    ]


async def view(session: AsyncSession, member: Membership, brief: Brief) -> dict[str, Any]:
    """A brief's page: what the lists show, and its reactions."""
    [one] = await views(session, member, [brief])
    return {**one, **await reactions.view(session, member, brief)}


async def react(
    session: AsyncSession, member: Membership, brief_id: uuid.UUID, emoji: str, *, on: bool
) -> None:
    """Adds (`on`) or takes back a reaction under a brief (services.reactions)."""
    brief = await get_brief(session, member, brief_id, lock=on)
    await reactions.react(session, member, brief, emoji, on=on)
