"""« Nouvelle brève » (contracts/notifications.md): for the members who switched it on, but its
author; by push and e-mail only, never in the app's bubbles; skipped once the brief is gone."""

import pytest
from tests.conftest import MakeOrg, MakePerson, Person
from tests.contract.helpers import notifications
from tests.contract.test_briefs import write
from tests.integration.test_notifications import emailed, send, states, subscribe

from sibylle.notify.push import MemoryPushSender

pytestmark = pytest.mark.integration

TYPE = "new_brief"


async def switch_on(person: Person, *channels: str) -> None:
    response = await person.client.put(
        "/api/me/notification-prefs",
        json=[{"type": TYPE, "channel": channel, "enabled": True} for channel in channels],
    )
    assert response.status_code == 200, response.text


async def test_off_until_switched_on(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    prefs = (await cami.client.get("/api/me/notification-prefs")).json()
    assert [p for p in prefs if p["type"] == TYPE] == [
        {"type": TYPE, "channel": "push", "enabled": False},
        {"type": TYPE, "channel": "email", "enabled": False},
    ]
    await write(hugo.client, org.id)
    assert await notifications(TYPE) == []


async def test_a_new_brief_reaches_who_switched_it_on_but_its_author(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    await person(org, "reader", "Manon")  # never switched it on
    await switch_on(hugo, "push", "email")  # its author: nothing for him
    await switch_on(cami, "push")
    await switch_on(leo, "email")
    await subscribe(cami)
    await subscribe(hugo, "ordinateur")

    brief = await write(
        hugo.client, org.id, title="Les brèves débarquent sur Sibylle", subtitle="Enfin"
    )
    queued = {n.account_id: n.payload for n in await notifications(TYPE)}
    assert set(queued) == {cami.account.id, leo.account.id}
    assert queued[cami.account.id] == {
        "org_id": str(org.id),
        "org_title": "Sophia Office",
        "brief_id": brief["id"],
        "title": "Les brèves débarquent sur Sibylle",
        "subtitle": "Enfin",
        "author": "Hugo",
        "member_id": str(cami.member.id),
    }
    # About no prono: no bubble, nothing in the list of the menus.
    unread = (await cami.client.get(f"/api/orgs/{org.id}/notifications/unread")).json()
    assert unread["total"] == 0

    push = MemoryPushSender()
    sender = await send(push)
    [(endpoint, message, _)] = push.sent
    assert endpoint.endswith("/telephone")
    assert message == {
        "type": TYPE,
        "title": "Sophia Office · Nouvelle brève",
        "body": "Les brèves débarquent sur Sibylle · par Hugo",
        "url": f"/o/{org.id}/breves/{brief['id']}",
        "tag": f"{TYPE}:{brief['id']}",
        "icon": "/icon-192.png",
    }
    [mail] = sender.sent
    assert mail.to == leo.account.email
    assert mail.subject == "Sophia Office · Brève : Les brèves débarquent sur Sibylle"
    assert "Hugo vient de publier une brève à la une." in mail.text
    assert f"http://localhost:5173/o/{org.id}/breves/{brief['id']}" in mail.html
    assert await states(TYPE) == {cami.account.id: "sent", leo.account.id: "sent"}

    # Edited afterwards: no second notification.
    edited = await hugo.client.patch(
        f"/api/orgs/{org.id}/briefs/{brief['id']}", json={"subtitle": "Enfin là"}
    )
    assert edited.status_code == 200, edited.text
    assert len(await notifications(TYPE)) == 2


async def test_a_brief_deleted_before_it_leaves_is_skipped(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    ines = await person(org, "editor", "Inès")
    cami = await person(org, "reader", "Cami")
    await switch_on(cami, "email")
    brief = await write(ines.client, org.id)
    deleted = await ines.client.delete(f"/api/orgs/{org.id}/briefs/{brief['id']}")
    assert deleted.status_code == 204
    assert emailed(await send()) == []
    assert await states(TYPE) == {cami.account.id: "skipped"}
