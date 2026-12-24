"""Drafts, seen by their author alone, and briefs published later."""

import uuid
from datetime import datetime, timedelta
from typing import Any

import pytest
from sqlalchemy import select
from tests.conftest import MakeOrg, MakePerson, Person
from tests.contract.helpers import notifications
from tests.contract.test_briefs import write
from tests.contract.test_front_page import front, headlines, in_hours
from tests.integration.test_brief_notifications import TYPE, switch_on

from sibylle import clock
from sibylle.db.models import Brief
from sibylle.db.session import transaction
from sibylle.realtime.ws import authorize
from sibylle.worker.jobs import publish_briefs

pytestmark = pytest.mark.contract


async def listed(who: Person, state: str = "published", **params: Any) -> list[str]:
    response = await who.client.get(
        f"/api/orgs/{who.member.org_id}/briefs", params={"state": state, **params}
    )
    assert response.status_code == 200, response.text
    return [b["title"] for b in response.json()["items"]]


async def test_a_draft_is_its_authors_alone(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    ines = await person(org, "editor", "Inès")
    cami = await person(org, "reader", "Cami")
    await switch_on(cami, "push")
    draft = await write(hugo.client, org.id, title="Pas encore prêt", state="draft")
    assert (draft["state"], draft["published_at"], draft["publish_at"]) == ("draft", None, None)
    path = f"/api/orgs/{org.id}/briefs/{draft['id']}"
    topic = f"brief:{draft['id']}"

    assert await listed(hugo, "draft") == ["Pas encore prêt"]
    assert await listed(hugo) == []
    assert (await hugo.client.get(path)).status_code == 200
    assert await authorize(hugo.account.id, topic) is not None

    # Not even the editor in chief sees, changes or deletes it.
    assert await listed(ines, "draft") == []
    for other in (ines, cami):
        assert await listed(other) == []
        assert (await other.client.get(path)).status_code == 404
        assert (await other.client.get(f"{path}/messages")).status_code == 404
        assert await authorize(other.account.id, topic) is None
        assert (await front(other.client, org.id))["headline"] is None
    assert (await ines.client.patch(path, json={"title": "À moi"})).status_code == 404
    assert (await ines.client.delete(path)).status_code == 404
    assert (await front(hugo.client, org.id))["headline"] is None
    assert await notifications(TYPE) == []

    # Neither its discussion nor its reactions are open, even to its author.
    for response in (
        await hugo.client.get(f"{path}/messages"),
        await hugo.client.post(f"{path}/messages", json={"body": "Déjà ?"}),
        await hugo.client.put(f"{path}/reactions/🔥"),
    ):
        assert response.status_code == 404, response.text

    # Published, it is everyone's, and the news goes out.
    response = await hugo.client.patch(path, json={"state": "published"})
    assert response.status_code == 200, response.text
    assert response.json()["published_at"] is not None
    assert await listed(hugo, "draft") == []
    assert await listed(cami) == ["Pas encore prêt"]
    assert [n.account_id for n in await notifications(TYPE)] == [cami.account.id]
    # For good.
    for state in ("draft", "scheduled"):
        response = await hugo.client.patch(path, json={"state": state, "publish_at": in_hours(2)})
        assert response.status_code == 409, response.text


async def test_a_scheduled_brief_comes_out_at_its_time(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    ines = await person(org, "editor", "Inès")
    cami = await person(org, "reader", "Cami")
    for who in (hugo, ines, cami):
        await switch_on(who, "push")
    later = await write(
        hugo.client, org.id, title="Le pot est vendredi", state="scheduled", publish_at=in_hours(2)
    )
    path = f"/api/orgs/{org.id}/briefs/{later['id']}"
    assert (later["state"], later["published_at"]) == ("scheduled", None)

    # The writers see it wait; the readers do not.
    assert await listed(ines, "scheduled") == ["Le pot est vendredi"]
    assert await listed(ines) == []
    assert (await ines.client.get(path)).status_code == 200
    assert (await cami.client.get(path)).status_code == 404
    assert await authorize(cami.account.id, f"brief:{later['id']}") is None
    for state in ("scheduled", "draft"):
        response = await cami.client.get(f"/api/orgs/{org.id}/briefs", params={"state": state})
        assert response.status_code == 403

    fake_clock.advance(timedelta(hours=1))
    await write(hugo.client, org.id, title="La machine à café est réparée")
    fake_clock.advance(timedelta(minutes=59))
    assert await publish_briefs() == 0
    fake_clock.advance(timedelta(minutes=1))
    assert await publish_briefs() == 1
    assert await publish_briefs() == 0

    # It takes its place by when it came out, not when it was written.
    page = await front(cami.client, org.id)
    assert headlines([page["headline"], *page["stories"]]) == [
        "Le pot est vendredi",
        "La machine à café est réparée",
    ]
    seen = (await cami.client.get(path)).json()
    assert (seen["state"], seen["publish_at"]) == ("published", None)
    since = clock.now() - datetime.fromisoformat(seen["published_at"])
    assert timedelta(0) <= since < timedelta(minutes=1)
    assert await listed(ines, "scheduled") == []
    # Everyone who asked for it but its author.
    told = {n.account_id for n in await notifications(TYPE) if n.payload["brief_id"] == seen["id"]}
    assert told == {ines.account.id, cami.account.id}


async def test_changing_when_a_brief_comes_out(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    ines = await person(org, "editor", "Inès")
    brief = await write(hugo.client, org.id, state="scheduled", publish_at=in_hours(2))
    path = f"/api/orgs/{org.id}/briefs/{brief['id']}"

    # Its text alone: its time stays. Another writer may move it, not take it as a draft.
    edited = (await ines.client.patch(path, json={"title": "Autre titre"})).json()
    assert (edited["state"], edited["publish_at"]) == ("scheduled", brief["publish_at"])
    moved = (await ines.client.patch(path, json={"publish_at": in_hours(5)})).json()
    assert moved["publish_at"] != brief["publish_at"]
    assert (await ines.client.patch(path, json={"state": "draft"})).status_code == 403
    response = await hugo.client.patch(path, json={"state": "draft"})
    assert (response.json()["state"], response.json()["publish_at"]) == ("draft", None)
    assert await listed(ines, "scheduled") == []
    assert (await hugo.client.delete(path)).status_code == 204


@pytest.mark.parametrize(("hours", "code"), [(None, "missing"), (-1, "in_past")])
async def test_the_time_of_a_scheduled_brief(
    make_org: MakeOrg, person: MakePerson, hours: int | None, code: str
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist")
    body = {"title": "Un titre", "state": "scheduled"}
    if hours is not None:
        body["publish_at"] = in_hours(hours)
    response = await hugo.client.post(f"/api/orgs/{org.id}/briefs", json=body)
    assert response.status_code == 422
    assert response.json()["error"]["fields"] == {"publish_at": code}


async def test_the_scheduled_list_pages_the_next_one_first(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist")
    for hours in (3, 1, 2):
        await write(
            hugo.client,
            org.id,
            title=f"Dans {hours} h",
            state="scheduled",
            publish_at=in_hours(hours),
        )
    url = f"/api/orgs/{org.id}/briefs"
    first = (await hugo.client.get(url, params={"state": "scheduled", "limit": 2})).json()
    assert [b["title"] for b in first["items"]] == ["Dans 1 h", "Dans 2 h"]
    assert await listed(hugo, "scheduled", limit=2, cursor=first["next_cursor"]) == ["Dans 3 h"]


async def test_deleting_an_account_takes_its_drafts(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    await person(org, "editor", "Inès")
    draft = await write(hugo.client, org.id, state="draft")
    kept = await write(hugo.client, org.id, title="Déjà parue")
    # Deleting the account takes the drafts with it, not what was published.
    response = await hugo.client.request("DELETE", "/api/me", json={"confirm": True})
    assert response.status_code == 204, response.text
    async with transaction() as session:
        ids = set((await session.scalars(select(Brief.id))).all())
    assert uuid.UUID(kept["id"]) in ids
    assert uuid.UUID(draft["id"]) not in ids
