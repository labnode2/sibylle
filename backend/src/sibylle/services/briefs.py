"""Briefs (« brèves »): the newsroom's short articles, written by journalists and the editor, read
by everyone. Each takes its place on la une among the open pronos by its publication time, and
has its discussion and its reactions, as a prono does (services.discussion, services.reactions)."""

import base64
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import Select, func, select, tuple_
from sqlalchemy.ext.asyncio import AsyncSession

from sibylle.api.errors import AppError
from sibylle.db.models import Brief, Membership, Message, Upload
from sibylle.domain.permissions import Action, can
from sibylle.realtime import bus
from sibylle.services import notifications, reactions
from sibylle.services.orgs import public_member

# The fields a brief is written with, and edited by.
FIELDS = ("title", "subtitle", "description", "image_id", "layout")


def _may_write(member: Membership) -> bool:
    return can(member.role, Action.WRITE_BRIEF)


def _visible(member: Membership) -> Select[Brief]:
    return select(Brief).where(Brief.org_id == member.org_id)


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
    """La une and the lists of the newsroom take the change."""
    await bus.publish(session, event, {"brief_id": str(brief.id)}, topics=[f"org:{brief.org_id}"])


async def get_brief(
    session: AsyncSession, member: Membership, brief_id: uuid.UUID, *, lock: bool = False
) -> Brief:
    query = _visible(member).where(Brief.id == brief_id)
    brief = await session.scalar(query.with_for_update() if lock else query)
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
    session.add(brief)
    await session.flush()
    await _announce(session, brief, "brief.published")
    await notifications.brief_published(session, brief, member)
    return brief


async def edit_brief(
    session: AsyncSession, member: Membership, brief_id: uuid.UUID, fields: dict[str, Any]
) -> Brief:
    """Changes only the fields sent; it keeps its place on la une (its publication time)."""
    if not _may_write(member):
        raise AppError("forbidden")
    brief = await get_brief(session, member, brief_id)
    # A title and a layout are never cleared.
    for name in ("title", "layout"):
        if name in fields and fields[name] is None:
            raise AppError("validation_error", {name: "missing"})
    if "image_id" in fields:
        await _check_image(session, member.org_id, fields["image_id"])
    for name in FIELDS:
        if name in fields:
            value = fields[name]
            setattr(brief, name, _text(value) if name in ("subtitle", "description") else value)
    await session.flush()
    await _announce(session, brief, "brief.edited")
    return brief


async def delete_brief(session: AsyncSession, member: Membership, brief_id: uuid.UUID) -> None:
    if not _may_write(member):
        raise AppError("forbidden")
    brief = await get_brief(session, member, brief_id)
    await _announce(session, brief, "brief.deleted")
    await session.delete(brief)
    await session.flush()


def _encode_cursor(brief: Brief) -> str:
    raw = f"{brief.published_at.isoformat()}|{brief.id}"
    return base64.urlsafe_b64encode(raw.encode()).decode()


def _decode_cursor(cursor: str) -> tuple[datetime, uuid.UUID]:
    try:
        published_at, brief_id = base64.urlsafe_b64decode(cursor.encode()).decode().split("|")
        return datetime.fromisoformat(published_at), uuid.UUID(brief_id)
    except (ValueError, UnicodeDecodeError) as error:
        raise AppError("validation_error", {"cursor": "invalid"}) from error


async def latest(
    session: AsyncSession, member: Membership, *, cursor: str | None = None, limit: int
) -> tuple[list[Brief], str | None]:
    """The newsroom's briefs, the most recent first."""
    query = _visible(member)
    if cursor:
        published_at, brief_id = _decode_cursor(cursor)
        query = query.where(tuple_(Brief.published_at, Brief.id) < (published_at, brief_id))
    rows = (
        await session.scalars(
            query.order_by(Brief.published_at.desc(), Brief.id.desc()).limit(limit + 1)
        )
    ).all()
    page = list(rows[:limit])
    return page, _encode_cursor(page[-1]) if len(rows) > limit else None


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
