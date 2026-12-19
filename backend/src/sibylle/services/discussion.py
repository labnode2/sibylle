"""The discussion under each prono (US14, research.md J9) and under each brief: messages read by
pages, written, liked and deleted, the same way under both. The screens follow it through the
prono's or the brief's topic: the events carry ids, and each screen reads the discussion again,
since `liked` and `can_delete` depend on the reader."""

import uuid
from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any, Literal

from sqlalchemy import ColumnElement, delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from sibylle import clock
from sibylle.api.errors import AppError
from sibylle.db.models import Brief, Membership, Message, MessageLike, Prono
from sibylle.domain.permissions import Action, can
from sibylle.realtime import bus
from sibylle.services import notifications
from sibylle.services.briefs import get_brief
from sibylle.services.orgs import active_members, public_member
from sibylle.services.pronos import HIDDEN_STATES, get_prono

PAGE = 20
PAGE_MAX = 50
BODY_MAX = 500


@dataclass(frozen=True)
class Thread:
    """What a discussion is under: a prono, or a brief."""

    subject: Prono | Brief

    @property
    def kind(self) -> Literal["prono", "brief"]:
        return "prono" if isinstance(self.subject, Prono) else "brief"

    @property
    def id(self) -> uuid.UUID:
        return self.subject.id

    def messages(self) -> ColumnElement[bool]:
        """Its messages, as a condition on `Message`."""
        column = Message.prono_id if self.kind == "prono" else Message.brief_id
        return column == self.id

    def new_message(self, **fields: Any) -> Message:
        return Message(**{f"{self.kind}_id": self.id}, **fields)


async def prono_thread(
    session: AsyncSession, member: Membership, prono_id: uuid.UUID, *, published: bool = True
) -> Thread:
    """The prono's discussion, if the member sees it; it opens with its publication (only a
    message already written is liked or deleted without that check)."""
    prono = await get_prono(session, member, prono_id)
    if published and prono.state in HIDDEN_STATES:
        raise AppError("invalid_state")
    return Thread(prono)


async def brief_thread(session: AsyncSession, member: Membership, brief_id: uuid.UUID) -> Thread:
    """The brief's discussion: open as soon as it is published, to the whole newsroom."""
    return Thread(await get_brief(session, member, brief_id))


async def _message(
    session: AsyncSession, thread: Thread, message_id: uuid.UUID, *, lock: bool = False
) -> Message:
    query = select(Message).where(Message.id == message_id, thread.messages())
    if lock:
        query = query.with_for_update()
    message = await session.scalar(query)
    if message is None:
        raise AppError("not_found")
    return message


async def message_count(session: AsyncSession, thread: Thread) -> int:
    count = await session.scalar(select(func.count()).select_from(Message).where(thread.messages()))
    return int(count or 0)


def _may_delete(member: Membership, message: Message) -> bool:
    return message.membership_id == member.id or can(member.role, Action.MODERATE_MESSAGES)


async def _views(
    session: AsyncSession, member: Membership, rows: Sequence[tuple[Message, Membership]]
) -> list[dict[str, Any]]:
    tagged = {id_ for message, _ in rows for id_ in message.mentions}
    pseudos: dict[uuid.UUID, str] = {}
    if tagged:
        pseudos = {
            id_: pseudo
            for id_, pseudo in await session.execute(
                select(Membership.id, Membership.pseudo).where(Membership.id.in_(tagged))
            )
        }
    likers: dict[uuid.UUID, list[tuple[uuid.UUID, str]]] = defaultdict(list)
    for message_id, liker_id, pseudo in await session.execute(
        select(MessageLike.message_id, Membership.id, Membership.pseudo)
        .join(Membership, Membership.id == MessageLike.membership_id)
        .where(MessageLike.message_id.in_([message.id for message, _ in rows]))
        .order_by(MessageLike.created_at, MessageLike.membership_id)
    ):
        likers[message_id].append((liker_id, pseudo))
    return [
        {
            "id": message.id,
            "author": public_member(author),
            "body": message.body,
            "mentions": [
                {"id": id_, "pseudo": pseudos[id_]} for id_ in message.mentions if id_ in pseudos
            ],
            "created_at": message.created_at,
            "likes": len(likers[message.id]),
            "liked": any(liker_id == member.id for liker_id, _ in likers[message.id]),
            "likers": [pseudo for _, pseudo in likers[message.id]],
            "can_delete": _may_delete(member, message),
        }
        for message, author in rows
    ]


async def page(
    session: AsyncSession,
    member: Membership,
    thread: Thread,
    *,
    before: uuid.UUID | None = None,
    limit: int = PAGE,
) -> tuple[list[dict[str, Any]], bool]:
    """The `limit` messages written before `before` (or the latest ones), oldest first, and
    whether older ones are left."""
    query = (
        select(Message, Membership)
        .join(Membership, Membership.id == Message.membership_id)
        .where(thread.messages())
    )
    if before is not None:
        query = query.where(Message.id < before)
    rows = (await session.execute(query.order_by(Message.id.desc()).limit(limit + 1))).all()
    newest_first = [(message, author) for message, author in rows[:limit]]
    return await _views(session, member, newest_first[::-1]), len(rows) > limit


async def _announce(
    session: AsyncSession, thread: Thread, event: str, message_id: uuid.UUID
) -> None:
    await bus.publish(
        session,
        event,
        {
            f"{thread.kind}_id": str(thread.id),
            "message_id": str(message_id),
            "message_count": await message_count(session, thread),
        },
        topics=[f"{thread.kind}:{thread.id}"],
    )


async def write(
    session: AsyncSession,
    member: Membership,
    thread: Thread,
    body: str,
    mentions: Sequence[uuid.UUID] = (),
) -> dict[str, Any]:
    if not can(member.role, Action.DISCUSS):
        raise AppError("forbidden")
    text = body.strip()
    if not text:
        raise AppError("validation_error", {"body": "empty"})
    if len(text) > BODY_MAX:
        raise AppError("validation_error", {"body": "too_long"})
    # Only the newsroom's active members can be tagged; each one once, in the order given.
    tagged = list(dict.fromkeys(mentions))
    if tagged:
        active = {m.id for m in await active_members(session, member.org_id)}
        if not all(id_ in active for id_ in tagged):
            raise AppError("validation_error", {"mentions": "unknown"})
    message = thread.new_message(membership_id=member.id, body=text, mentions=tagged)
    session.add(message)
    await session.flush()
    await notifications.message_posted(session, thread.subject, message, member)
    await _announce(session, thread, "message.posted", message.id)
    [view] = await _views(session, member, [(message, member)])
    return view


async def remove(
    session: AsyncSession, member: Membership, thread: Thread, message_id: uuid.UUID
) -> None:
    """Its author deletes a message, or the editor removes it; its likes go with it."""
    message = await _message(session, thread, message_id, lock=True)
    if not _may_delete(member, message):
        raise AppError("forbidden")
    await session.execute(delete(Message).where(Message.id == message.id))
    await _announce(session, thread, "message.deleted", message.id)


async def like(
    session: AsyncSession,
    member: Membership,
    thread: Thread,
    message_id: uuid.UUID,
    *,
    on: bool,
) -> None:
    """Likes (`on`) a message or takes the like back; doing it twice changes nothing."""
    # Held until the end: a message deleted meanwhile waits for the like, and takes it along.
    message = await session.scalar(
        select(Message)
        .where(Message.id == message_id, thread.messages())
        .with_for_update(key_share=True)
    )
    if message is None:
        raise AppError("not_found")
    if on:
        await session.execute(
            insert(MessageLike)
            .values(message_id=message.id, membership_id=member.id, created_at=clock.now())
            .on_conflict_do_nothing()
        )
    else:
        await session.execute(
            delete(MessageLike).where(
                MessageLike.message_id == message.id, MessageLike.membership_id == member.id
            )
        )
    likes = await session.scalar(
        select(func.count()).select_from(MessageLike).where(MessageLike.message_id == message.id)
    )
    await bus.publish(
        session,
        "message.liked",
        {
            f"{thread.kind}_id": str(thread.id),
            "message_id": str(message.id),
            "likes": int(likes or 0),
        },
        topics=[f"{thread.kind}:{thread.id}"],
    )
