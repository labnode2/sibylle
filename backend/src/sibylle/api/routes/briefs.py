"""A newsroom's briefs (« brèves »)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Query, Response

from sibylle.api.deps import CurrentMember, Db, Emoji
from sibylle.api.schemas import BriefDetail, BriefIn, BriefList, BriefOut, BriefPatch, BriefState
from sibylle.domain.briefs import State
from sibylle.services import briefs

router = APIRouter(prefix="/orgs/{org_id}/briefs", tags=["briefs"])


@router.get("")
async def list_briefs(
    org_id: uuid.UUID,
    member: CurrentMember,
    session: Db,
    state: BriefState = "published",
    cursor: str | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 30,
) -> BriefList:
    """The published briefs; for the writers, those scheduled (`state=scheduled`, the next one
    first) and their own drafts (`state=draft`, the last changed first)."""
    page, next_cursor = await briefs.latest(
        session, member, state=State(state), cursor=cursor, limit=limit
    )
    items = [BriefOut.model_validate(view) for view in await briefs.views(session, member, page)]
    return BriefList(items=items, next_cursor=next_cursor)


@router.post("", status_code=201)
async def create_brief(
    org_id: uuid.UUID, body: BriefIn, member: CurrentMember, session: Db
) -> BriefDetail:
    brief = await briefs.create_brief(session, member, body.model_dump())
    return BriefDetail.model_validate(await briefs.view(session, member, brief))


@router.get("/{brief_id}")
async def get_brief(
    org_id: uuid.UUID, brief_id: uuid.UUID, member: CurrentMember, session: Db
) -> BriefDetail:
    brief = await briefs.get_brief(session, member, brief_id, unpublished=True)
    return BriefDetail.model_validate(await briefs.view(session, member, brief))


@router.patch("/{brief_id}")
async def edit_brief(
    org_id: uuid.UUID, brief_id: uuid.UUID, body: BriefPatch, member: CurrentMember, session: Db
) -> BriefDetail:
    brief = await briefs.edit_brief(session, member, brief_id, body.model_dump(exclude_unset=True))
    return BriefDetail.model_validate(await briefs.view(session, member, brief))


@router.delete("/{brief_id}", status_code=204)
async def delete_brief(
    org_id: uuid.UUID, brief_id: uuid.UUID, member: CurrentMember, session: Db
) -> Response:
    await briefs.delete_brief(session, member, brief_id)
    return Response(status_code=204)


@router.put("/{brief_id}/reactions/{emoji}", status_code=204)
async def add_reaction(
    org_id: uuid.UUID, brief_id: uuid.UUID, emoji: Emoji, member: CurrentMember, session: Db
) -> Response:
    await briefs.react(session, member, brief_id, emoji, on=True)
    return Response(status_code=204)


@router.delete("/{brief_id}/reactions/{emoji}", status_code=204)
async def remove_reaction(
    org_id: uuid.UUID, brief_id: uuid.UUID, emoji: Emoji, member: CurrentMember, session: Db
) -> Response:
    await briefs.react(session, member, brief_id, emoji, on=False)
    return Response(status_code=204)
