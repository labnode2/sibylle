"""The discussion under a prono (US14) or under a brief: its messages, and their likes. The same
five routes under both."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Query, Response

from sibylle.api.deps import CurrentMember, Db
from sibylle.api.schemas import MessageIn, MessageOut, MessagePage
from sibylle.services import discussion

router = APIRouter(prefix="/orgs/{org_id}/pronos/{prono_id}/messages", tags=["discussion"])
brief_router = APIRouter(prefix="/orgs/{org_id}/briefs/{brief_id}/messages", tags=["discussion"])


async def _page(
    session: Db,
    member: CurrentMember,
    thread: discussion.Thread,
    before: uuid.UUID | None,
    limit: int,
) -> MessagePage:
    items, has_more = await discussion.page(session, member, thread, before=before, limit=limit)
    return MessagePage(items=[MessageOut.model_validate(i) for i in items], has_more=has_more)


async def _write(
    session: Db, member: CurrentMember, thread: discussion.Thread, body: MessageIn
) -> MessageOut:
    return MessageOut.model_validate(
        await discussion.write(session, member, thread, body.body, body.mentions)
    )


Limit = Annotated[int, Query(ge=1, le=discussion.PAGE_MAX)]


# Under a prono


@router.get("")
async def list_messages(
    org_id: uuid.UUID,
    prono_id: uuid.UUID,
    member: CurrentMember,
    session: Db,
    before: uuid.UUID | None = None,
    limit: Limit = discussion.PAGE,
) -> MessagePage:
    thread = await discussion.prono_thread(session, member, prono_id)
    return await _page(session, member, thread, before, limit)


@router.post("", status_code=201)
async def write_message(
    org_id: uuid.UUID, prono_id: uuid.UUID, body: MessageIn, member: CurrentMember, session: Db
) -> MessageOut:
    thread = await discussion.prono_thread(session, member, prono_id)
    return await _write(session, member, thread, body)


@router.delete("/{message_id}", status_code=204)
async def delete_message(
    org_id: uuid.UUID,
    prono_id: uuid.UUID,
    message_id: uuid.UUID,
    member: CurrentMember,
    session: Db,
) -> Response:
    thread = await discussion.prono_thread(session, member, prono_id, published=False)
    await discussion.remove(session, member, thread, message_id)
    return Response(status_code=204)


@router.put("/{message_id}/like", status_code=204)
async def like_message(
    org_id: uuid.UUID,
    prono_id: uuid.UUID,
    message_id: uuid.UUID,
    member: CurrentMember,
    session: Db,
) -> Response:
    thread = await discussion.prono_thread(session, member, prono_id, published=False)
    await discussion.like(session, member, thread, message_id, on=True)
    return Response(status_code=204)


@router.delete("/{message_id}/like", status_code=204)
async def unlike_message(
    org_id: uuid.UUID,
    prono_id: uuid.UUID,
    message_id: uuid.UUID,
    member: CurrentMember,
    session: Db,
) -> Response:
    thread = await discussion.prono_thread(session, member, prono_id, published=False)
    await discussion.like(session, member, thread, message_id, on=False)
    return Response(status_code=204)


# Under a brief


@brief_router.get("")
async def list_brief_messages(
    org_id: uuid.UUID,
    brief_id: uuid.UUID,
    member: CurrentMember,
    session: Db,
    before: uuid.UUID | None = None,
    limit: Limit = discussion.PAGE,
) -> MessagePage:
    thread = await discussion.brief_thread(session, member, brief_id)
    return await _page(session, member, thread, before, limit)


@brief_router.post("", status_code=201)
async def write_brief_message(
    org_id: uuid.UUID, brief_id: uuid.UUID, body: MessageIn, member: CurrentMember, session: Db
) -> MessageOut:
    thread = await discussion.brief_thread(session, member, brief_id)
    return await _write(session, member, thread, body)


@brief_router.delete("/{message_id}", status_code=204)
async def delete_brief_message(
    org_id: uuid.UUID,
    brief_id: uuid.UUID,
    message_id: uuid.UUID,
    member: CurrentMember,
    session: Db,
) -> Response:
    thread = await discussion.brief_thread(session, member, brief_id)
    await discussion.remove(session, member, thread, message_id)
    return Response(status_code=204)


@brief_router.put("/{message_id}/like", status_code=204)
async def like_brief_message(
    org_id: uuid.UUID,
    brief_id: uuid.UUID,
    message_id: uuid.UUID,
    member: CurrentMember,
    session: Db,
) -> Response:
    thread = await discussion.brief_thread(session, member, brief_id)
    await discussion.like(session, member, thread, message_id, on=True)
    return Response(status_code=204)


@brief_router.delete("/{message_id}/like", status_code=204)
async def unlike_brief_message(
    org_id: uuid.UUID,
    brief_id: uuid.UUID,
    message_id: uuid.UUID,
    member: CurrentMember,
    session: Db,
) -> Response:
    thread = await discussion.brief_thread(session, member, brief_id)
    await discussion.like(session, member, thread, message_id, on=False)
    return Response(status_code=204)
