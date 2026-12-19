"""Reactions under a brief, as under a prono (research.md J21): any emoji, once per member, who
gave what, live on the brief's topic, gone with the brief."""

import json
from typing import Any
from urllib.parse import quote

import pytest
from sqlalchemy import func, select
from tests.conftest import MakeOrg, MakePerson
from tests.contract.helpers import assert_no_private_data
from tests.contract.test_briefs import write as publish_brief
from tests.integration.test_realtime_bets import connect, next_of

from sibylle.db.models import Reaction
from sibylle.db.session import transaction

pytestmark = pytest.mark.contract


def url(org_id: object, brief_id: str, action: str = "") -> str:
    base = f"/api/orgs/{org_id}/briefs/{brief_id}"
    return f"{base}/{action}" if action else base


async def test_reactions_under_a_brief(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    brief = await publish_brief(hugo.client, org.id)
    assert (brief["reactions"], brief["my_reactions"], brief["reactors"]) == ({}, [], {})
    react = url(org.id, brief["id"], "reactions")

    assert (await cami.client.put(f"{react}/🎰")).status_code == 204
    assert (await cami.client.put(f"{react}/🎰")).status_code == 204  # twice: still one
    assert (await leo.client.put(f"{react}/🎰")).status_code == 204
    assert (await leo.client.put(f"{react}/{quote('👍🏽')}")).status_code == 204
    assert (await hugo.client.put(f"{react}/🎰")).status_code == 204

    seen_by_cami: dict[str, Any] = (await cami.client.get(url(org.id, brief["id"]))).json()
    assert list(seen_by_cami["reactions"].items()) == [("🎰", 3), ("👍🏽", 1)]
    assert seen_by_cami["my_reactions"] == ["🎰"]
    assert seen_by_cami["reactors"] == {"🎰": ["Léo", "Hugo"], "👍🏽": ["Léo"]}
    assert_no_private_data(seen_by_cami)
    # Not in the lists: only the brief's page shows them.
    listed = (await cami.client.get(f"/api/orgs/{org.id}/briefs")).json()["items"][0]
    assert "reactions" not in listed

    # A second press takes it back; the edit form gets the page back with its reactions.
    assert (await cami.client.delete(f"{react}/🎰")).status_code == 204
    edited = await hugo.client.patch(url(org.id, brief["id"]), json={"title": "Le café revient"})
    assert edited.status_code == 200, edited.text
    assert edited.json()["reactions"] == {"🎰": 2, "👍🏽": 1}
    assert edited.json()["reactors"] == {"🎰": ["Léo"], "👍🏽": ["Léo"]}

    for text in ("jackpot", "🐙🐙", quote("❤")):
        response = await cami.client.put(f"{react}/{text}")
        assert response.status_code == 422, text
    outsider = await person(await make_org("Autre rédaction"))
    assert (await outsider.client.put(f"{react}/💪")).status_code == 404
    assert (await outsider.client.delete(f"{react}/🎰")).status_code == 404


async def test_twenty_other_emojis_under_a_brief(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist")
    brief = await publish_brief(hugo.client, org.id)
    react = url(org.id, brief["id"], "reactions")
    for emoji in (chr(0x1F600 + i) for i in range(20)):
        assert (await hugo.client.put(f"{react}/{emoji}")).status_code == 204
    refused = await hugo.client.put(f"{react}/🐙")
    assert (refused.status_code, refused.json()["error"]["code"]) == (409, "too_many_reactions")
    assert (await hugo.client.put(f"{react}/😬")).status_code == 204


async def test_brief_reactions_reach_the_screens_live_and_go_with_it(
    make_org: MakeOrg, person: MakePerson, live_server: str
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    brief = await publish_brief(hugo.client, org.id)
    socket = await connect(live_server, hugo)
    await socket.send(json.dumps({"type": "subscribe", "topics": [f"brief:{brief['id']}"]}))
    assert (await next_of(socket, "subscribed"))["topics"] == [f"brief:{brief['id']}"]

    assert (await cami.client.put(url(org.id, brief["id"], "reactions/🙌"))).status_code == 204
    changed = await next_of(socket, "event")
    assert (changed["event"], changed["data"]) == (
        "reaction.changed",
        {"brief_id": brief["id"], "reactions": {"🙌": 1}},
    )
    await socket.close()

    assert (await hugo.client.delete(url(org.id, brief["id"]))).status_code == 204
    async with transaction() as session:
        left = await session.scalar(select(func.count()).select_from(Reaction))
    assert left == 0
