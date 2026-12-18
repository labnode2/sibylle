"""A newsroom's briefs (« brèves »)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Query, Response

from sibylle.api.deps import CurrentMember, Db
from sibylle.api.schemas import BriefIn, BriefList, BriefOut, BriefPatch
from sibylle.services import briefs

router = APIRouter(prefix="/orgs/{org_id}/briefs", tags=["briefs"])


@router.get("")
async def list_briefs(
    org_id: uuid.UUID,
    member: CurrentMember,
    session: Db,
    cursor: str | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 30,
) -> BriefList:
    page, next_cursor = await briefs.latest(session, member, cursor=cursor, limit=limit)
    items = [BriefOut.model_validate(view) for view in await briefs.views(session, member, page)]
    return BriefList(items=items, next_cursor=next_cursor)


@router.post("", status_code=201)
async def create_brief(
    org_id: uuid.UUID, body: BriefIn, member: CurrentMember, session: Db
) -> BriefOut:
    brief = await briefs.create_brief(session, member, body.model_dump())
    return BriefOut.model_validate(await briefs.view(session, member, brief))


@router.get("/{brief_id}")
async def get_brief(
    org_id: uuid.UUID, brief_id: uuid.UUID, member: CurrentMember, session: Db
) -> BriefOut:
    brief = await briefs.get_brief(session, member, brief_id)
    return BriefOut.model_validate(await briefs.view(session, member, brief))


@router.patch("/{brief_id}")
async def edit_brief(
    org_id: uuid.UUID, brief_id: uuid.UUID, body: BriefPatch, member: CurrentMember, session: Db
) -> BriefOut:
    brief = await briefs.edit_brief(session, member, brief_id, body.model_dump(exclude_unset=True))
    return BriefOut.model_validate(await briefs.view(session, member, brief))


@router.delete("/{brief_id}", status_code=204)
async def delete_brief(
    org_id: uuid.UUID, brief_id: uuid.UUID, member: CurrentMember, session: Db
) -> Response:
    await briefs.delete_brief(session, member, brief_id)
    return Response(status_code=204)
