"""The discussion under a brief: the same as a prono's (spec FR-082, FR-140 to FR-143), its
messages, likes, deletions, live events and notifications."""

import json
from typing import Any

import httpx
import pytest
from sqlalchemy import func, select
from tests.conftest import MakeOrg, MakePerson
from tests.contract.helpers import assert_no_private_data, notifications
from tests.contract.test_briefs import write as publish_brief
from tests.contract.test_front_page import front
from tests.integration.test_notifications import send, subscribe
from tests.integration.test_realtime_bets import connect, next_of

from sibylle.db.models import Message, MessageLike
from sibylle.db.session import transaction
from sibylle.notify.push import MemoryPushSender

pytestmark = pytest.mark.contract

HINT = "Enfin ! Je ramène les croissants."


def messages_url(org_id: object, brief_id: str, *rest: str) -> str:
    return "/".join([f"/api/orgs/{org_id}/briefs/{brief_id}/messages", *rest])


async def say(
    client: httpx.AsyncClient,
    org_id: object,
    brief_id: str,
    body: str,
    mentions: list[str] | None = None,
) -> dict[str, Any]:
    response = await client.post(
        messages_url(org_id, brief_id), json={"body": body, "mentions": mentions or []}
    )
    assert response.status_code == 201, response.text
    message: dict[str, Any] = response.json()
    return message


async def read(
    client: httpx.AsyncClient, org_id: object, brief_id: str, **params: Any
) -> dict[str, Any]:
    response = await client.get(messages_url(org_id, brief_id), params=params)
    assert response.status_code == 200, response.text
    page: dict[str, Any] = response.json()
    assert_no_private_data(page)
    return page


async def count_of(client: httpx.AsyncClient, org_id: object, brief_id: str) -> int:
    """The number of messages, as the brief, the list and la une give it."""
    detail = (await client.get(f"/api/orgs/{org_id}/briefs/{brief_id}")).json()
    listed = (await client.get(f"/api/orgs/{org_id}/briefs")).json()
    [summary] = [b for b in listed["items"] if b["id"] == brief_id]
    page = await front(client, org_id)
    [story] = [
        s["brief"]
        for s in [page["headline"], *page["stories"]]
        if s["type"] == "brief" and s["brief"]["id"] == brief_id
    ]
    assert detail["message_count"] == summary["message_count"] == story["message_count"]
    value: int = detail["message_count"]
    return value


async def test_members_discuss_a_brief(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    brief = await publish_brief(hugo.client, org.id)
    assert await count_of(cami.client, org.id, brief["id"]) == 0

    mine = await say(cami.client, org.id, brief["id"], f"  {HINT}\n")
    assert (mine["body"], mine["author"]["pseudo"], mine["likes"], mine["can_delete"]) == (
        HINT,
        "Cami",
        0,
        True,
    )
    await say(leo.client, org.id, brief["id"], "Il était temps.")
    page = await read(hugo.client, org.id, brief["id"])
    assert [(m["author"]["pseudo"], m["body"]) for m in page["items"]] == [
        ("Cami", HINT),
        ("Léo", "Il était temps."),
    ]
    assert (page["has_more"], [m["can_delete"] for m in page["items"]]) == (False, [False, False])
    assert await count_of(leo.client, org.id, brief["id"]) == 2

    # The same limits as under a prono, and 20 at a time.
    for body, problem in (("   \n ", "empty"), ("x" * 501, "too_long")):
        refused = await cami.client.post(messages_url(org.id, brief["id"]), json={"body": body})
        assert refused.status_code == 422, refused.text
        assert refused.json()["error"]["fields"] == {"body": problem}
    few = await read(cami.client, org.id, brief["id"], limit=1)
    assert ([m["body"] for m in few["items"]], few["has_more"]) == (["Il était temps."], True)

    # A brief's messages stay under it: none under a prono, nor under another brief.
    other = await publish_brief(hugo.client, org.id, title="Une autre brève")
    assert (await read(cami.client, org.id, other["id"]))["items"] == []
    elsewhere = messages_url(org.id, other["id"], mine["id"], "like")
    assert (await cami.client.put(elsewhere)).status_code == 404

    # Another newsroom sees nothing.
    outsider = await person(await make_org("Autre rédaction"))
    assert (await outsider.client.get(messages_url(org.id, brief["id"]))).status_code == 404
    posted = await outsider.client.post(messages_url(org.id, brief["id"]), json={"body": "Coucou"})
    assert posted.status_code == 404


async def test_liking_and_deleting_under_a_brief(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    ines = await person(org, "editor", "Inès")
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    brief = await publish_brief(hugo.client, org.id)
    first = await say(cami.client, org.id, brief["id"], HINT)
    second = await say(leo.client, org.id, brief["id"], "Hors charte !")
    like = messages_url(org.id, brief["id"], first["id"], "like")

    assert (await leo.client.put(like)).status_code == 204
    assert (await leo.client.put(like)).status_code == 204  # twice: still one
    assert (await hugo.client.put(like)).status_code == 204
    [seen, _] = (await read(leo.client, org.id, brief["id"]))["items"]
    assert (seen["likes"], seen["liked"], seen["likers"]) == (2, True, ["Léo", "Hugo"])
    assert (await leo.client.delete(like)).status_code == 204
    [seen, _] = (await read(cami.client, org.id, brief["id"]))["items"]
    assert (seen["likes"], seen["liked"], seen["likers"]) == (1, False, ["Hugo"])

    # Its author deletes hers, with its likes; the editor removes anyone's, nobody else does.
    for other in (leo, hugo):
        refused = await other.client.delete(messages_url(org.id, brief["id"], first["id"]))
        assert refused.status_code == 403
    assert (
        await cami.client.delete(messages_url(org.id, brief["id"], first["id"]))
    ).status_code == 204
    async with transaction() as session:
        assert await session.scalar(select(func.count()).select_from(MessageLike)) == 0
    [left] = (await read(ines.client, org.id, brief["id"]))["items"]
    assert left["can_delete"] is True
    assert (
        await ines.client.delete(messages_url(org.id, brief["id"], second["id"]))
    ).status_code == 204
    assert await count_of(cami.client, org.id, brief["id"]) == 0


async def test_a_deleted_brief_takes_its_discussion_along(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    brief = await publish_brief(hugo.client, org.id)
    await say(leo.client, org.id, brief["id"], "Premier !")
    message = await say(cami.client, org.id, brief["id"], "@Léo tu viens ?", [str(leo.member.id)])
    await hugo.client.put(messages_url(org.id, brief["id"], message["id"], "like"))
    assert len(await notifications("mention")) == 1

    assert (await hugo.client.delete(f"/api/orgs/{org.id}/briefs/{brief['id']}")).status_code == 204
    async with transaction() as session:
        assert await session.scalar(select(func.count()).select_from(Message)) == 0
        assert await session.scalar(select(func.count()).select_from(MessageLike)) == 0
    assert (await cami.client.get(messages_url(org.id, brief["id"]))).status_code == 404
    # Its notification has nothing left to show: it does not leave.
    await subscribe(leo)
    push = MemoryPushSender()
    await send(push)
    assert push.sent == []
    assert {n.state for n in await notifications("mention")} == {"skipped"}


async def test_brief_messages_and_likes_reach_the_screens_live(
    make_org: MakeOrg, person: MakePerson, live_server: str
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    brief = await publish_brief(hugo.client, org.id)
    socket = await connect(live_server, hugo)
    await socket.send(json.dumps({"type": "subscribe", "topics": [f"brief:{brief['id']}"]}))
    assert (await next_of(socket, "subscribed"))["topics"] == [f"brief:{brief['id']}"]

    message = await say(cami.client, org.id, brief["id"], HINT)
    posted = await next_of(socket, "event")
    assert (posted["event"], posted["data"]) == (
        "message.posted",
        {"brief_id": brief["id"], "message_id": message["id"], "message_count": 1},
    )
    await hugo.client.put(messages_url(org.id, brief["id"], message["id"], "like"))
    liked = await next_of(socket, "event")
    assert (liked["event"], liked["data"]) == (
        "message.liked",
        {"brief_id": brief["id"], "message_id": message["id"], "likes": 1},
    )
    await cami.client.delete(messages_url(org.id, brief["id"], message["id"]))
    deleted = await next_of(socket, "event")
    assert (deleted["event"], deleted["data"]["message_count"]) == ("message.deleted", 0)
    await socket.close()

    # Another newsroom cannot follow it.
    outsider = await person(await make_org("Autre rédaction"))
    socket = await connect(live_server, outsider)
    await socket.send(json.dumps({"type": "subscribe", "topics": [f"brief:{brief['id']}"]}))
    refused = await next_of(socket, "error")
    assert (refused["code"], refused["topic"]) == ("forbidden_topic", f"brief:{brief['id']}")
    await socket.close()


async def test_a_brief_discussion_notifies_as_a_prono_does(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    ines = await person(org, "reader", "Inès")
    brief = await publish_brief(hugo.client, org.id, title="La machine à café est réparée")

    await say(cami.client, org.id, brief["id"], "Premier !")
    tagging = await say(leo.client, org.id, brief["id"], "Salut @Inès", [str(ines.member.id)])
    # Cami wrote before: told. Inès is tagged: told as such. Léo wrote it: not told.
    [discussion] = await notifications("discussion")
    [mention] = await notifications("mention")
    assert (discussion.account_id, mention.account_id) == (cami.account.id, ines.account.id)
    assert mention.dedupe_key == f"mention:{tagging['id']}:{ines.account.id}"
    assert mention.payload["brief_id"] == brief["id"] and "prono_id" not in mention.payload
    assert (mention.payload["question"], mention.payload["author"]) == (
        "La machine à café est réparée",
        "Léo",
    )

    # One unread per member and discussion; it shows in the list, about the brief.
    await say(leo.client, org.id, brief["id"], "Et encore")
    assert len(await notifications("discussion")) == 1
    listed = (await ines.client.get(f"/api/orgs/{org.id}/notifications")).json()
    [item] = [i for i in listed["items"] if i["type"] == "mention"]
    assert (item["brief_id"], item["prono_id"], item["question"]) == (
        brief["id"],
        None,
        "La machine à café est réparée",
    )

    # The push and the e-mail lead to the brief's page.
    await subscribe(ines)
    push = MemoryPushSender()
    mails = [m for m in (await send(push)).sent if m.to == ines.account.email]
    [mail] = [m for m in mails if "t'a taggé" in m.subject]
    assert f"/o/{org.id}/breves/{brief['id']}" in mail.text
    [(_, pushed, _)] = [p for p in push.sent if p[1]["type"] == "mention"]
    assert pushed["url"] == f"/o/{org.id}/breves/{brief['id']}"
    assert pushed["tag"] == f"mention:{brief['id']}"

    # Opening the brief reads them; the next message notifies again. The bubbles of the pronos
    # never count them.
    unread = (await cami.client.get(f"/api/orgs/{org.id}/notifications/unread")).json()
    assert unread == {"total": 0, "pronos": []}
    read = await cami.client.post(
        f"/api/orgs/{org.id}/notifications/read", json={"brief_id": brief["id"]}
    )
    assert read.status_code == 204
    assert all(
        n.read_at is not None
        for n in await notifications("discussion")
        if n.account_id == cami.account.id
    )
    await say(leo.client, org.id, brief["id"], "Encore un")
    assert len(await notifications("discussion")) == 2


async def test_my_brief_messages_are_exported(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    brief = await publish_brief(hugo.client, org.id)
    mine = await say(cami.client, org.id, brief["id"], HINT)
    await hugo.client.put(messages_url(org.id, brief["id"], mine["id"], "like"))

    export = (await cami.client.get("/api/me/export")).json()
    [newsroom] = export["newsrooms"]
    assert [
        (m["brief_id"], m["prono_id"], m["body"], m["likes"]) for m in newsroom["messages"]
    ] == [(brief["id"], None, HINT, 1)]
