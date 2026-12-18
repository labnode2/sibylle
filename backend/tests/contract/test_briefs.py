from datetime import timedelta
from typing import Any

import httpx
import pytest
from tests.conftest import MakeOrg, MakePerson
from tests.contract.helpers import assert_no_private_data
from tests.contract.test_front_page import front, headlines, in_hours
from tests.contract.test_pronos import png, publish

from sibylle import clock
from sibylle.worker.jobs import advance_pronos

pytestmark = pytest.mark.contract


async def write(client: httpx.AsyncClient, org_id: object, **changes: Any) -> dict[str, Any]:
    body: dict[str, Any] = {"title": "La machine à café est réparée"}
    body.update(changes)
    response = await client.post(f"/api/orgs/{org_id}/briefs", json=body)
    assert response.status_code == 201, response.text
    data: dict[str, Any] = response.json()
    return data


async def image(client: httpx.AsyncClient, org_id: object) -> str:
    response = await client.post(
        f"/api/orgs/{org_id}/uploads", files={"file": ("photo.png", png((60, 40)), "image/png")}
    )
    assert response.status_code == 201, response.text
    upload_id: str = response.json()["id"]
    return upload_id


async def test_the_newsroom_writes_a_brief(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    photo = await image(hugo.client, org.id)

    brief = await write(
        hugo.client,
        org.id,
        title="  La machine à café est réparée  ",
        subtitle=" Après trois semaines de panne ",
        description="Le technicien est passé ce matin.\nLe premier café est offert.",
        image_id=photo,
        layout="cover",
    )
    assert {k: brief[k] for k in ("title", "subtitle", "description", "layout", "image_id")} == {
        "title": "La machine à café est réparée",
        "subtitle": "Après trois semaines de panne",
        "description": "Le technicien est passé ce matin.\nLe premier café est offert.",
        "layout": "cover",
        "image_id": photo,
    }
    assert brief["image_url"] == f"/api/orgs/{org.id}/uploads/{photo}"
    assert (brief["created_by"]["pseudo"], brief["can_edit"]) == ("Hugo", True)

    # A reader reads it, in the list and on its own, but neither edits nor deletes it.
    seen = (await cami.client.get(f"/api/orgs/{org.id}/briefs/{brief['id']}")).json()
    assert_no_private_data(seen)
    assert (seen["title"], seen["can_edit"]) == ("La machine à café est réparée", False)
    listed = (await cami.client.get(f"/api/orgs/{org.id}/briefs")).json()
    assert [b["id"] for b in listed["items"]] == [brief["id"]]
    assert listed["next_cursor"] is None
    for response in (
        await cami.client.post(f"/api/orgs/{org.id}/briefs", json={"title": "Une brève de Cami"}),
        await cami.client.patch(f"/api/orgs/{org.id}/briefs/{brief['id']}", json={"title": "Non"}),
        await cami.client.delete(f"/api/orgs/{org.id}/briefs/{brief['id']}"),
    ):
        assert response.status_code == 403, response.text


async def test_a_brief_without_image_subtitle_or_text(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    ines = await person(org, "editor", "Inès")
    brief = await write(ines.client, org.id, subtitle="  ", description="")
    assert (brief["subtitle"], brief["description"], brief["image_url"], brief["layout"]) == (
        None,
        None,
        None,
        "top",
    )


async def test_what_a_brief_refuses(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist")
    elsewhere = await person(await make_org("Autre rédaction"), "journalist")
    foreign = await image(elsewhere.client, elsewhere.member.org_id)
    for body, field, code in (
        ({"title": "Ok"}, "title", "string_too_short"),
        ({"title": "x" * 121}, "title", "string_too_long"),
        ({"title": "Un titre", "subtitle": "x" * 201}, "subtitle", "string_too_long"),
        ({"title": "Un titre", "description": "x" * 2001}, "description", "string_too_long"),
        ({"title": "Un titre", "layout": "diagonal"}, "layout", "literal_error"),
        ({"title": "Un titre", "image_id": foreign}, "image_id", "unknown"),
    ):
        response = await hugo.client.post(f"/api/orgs/{org.id}/briefs", json=body)
        assert response.status_code == 422, response.text
        assert response.json()["error"]["fields"] == {field: code}


async def test_editing_and_deleting_a_brief(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    ines = await person(org, "editor", "Inès")
    photo = await image(hugo.client, org.id)
    brief = await write(hugo.client, org.id, image_id=photo, subtitle="Enfin")
    path = f"/api/orgs/{org.id}/briefs/{brief['id']}"

    # Another journalist of the newsroom edits it: only what is sent changes.
    response = await ines.client.patch(path, json={"layout": "side", "subtitle": None})
    assert response.status_code == 200, response.text
    edited = response.json()
    assert (edited["title"], edited["subtitle"], edited["layout"], edited["image_id"]) == (
        "La machine à café est réparée",
        None,
        "side",
        photo,
    )
    assert edited["published_at"] == brief["published_at"]
    response = await ines.client.patch(path, json={"image_id": None})
    assert response.json()["image_url"] is None
    response = await ines.client.patch(path, json={"title": None})
    assert response.status_code == 422
    assert response.json()["error"]["fields"] == {"title": "missing"}

    assert (await ines.client.delete(path)).status_code == 204
    assert (await hugo.client.get(path)).status_code == 404
    assert (await hugo.client.delete(path)).status_code == 404
    assert (await hugo.client.get(f"/api/orgs/{org.id}/briefs")).json()["items"] == []


async def test_briefs_stay_in_their_newsroom(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist")
    brief = await write(hugo.client, org.id)
    other = await make_org("Autre rédaction")
    outsider = await person(other, "editor")
    assert (await outsider.client.get(f"/api/orgs/{org.id}/briefs")).status_code == 404
    # Not even through their own newsroom's address.
    response = await outsider.client.get(f"/api/orgs/{other.id}/briefs/{brief['id']}")
    assert response.status_code == 404
    response = await outsider.client.delete(f"/api/orgs/{other.id}/briefs/{brief['id']}")
    assert response.status_code == 404


async def test_the_list_pages_the_most_recent_first(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist")
    titles = [f"Brève numéro {n}" for n in range(5)]
    for title in titles:
        await write(hugo.client, org.id, title=title)
        fake_clock.advance(timedelta(minutes=5))
    seen: list[str] = []
    cursor = None
    while True:
        params: dict[str, Any] = {"limit": 2, **({"cursor": cursor} if cursor else {})}
        page = (await hugo.client.get(f"/api/orgs/{org.id}/briefs", params=params)).json()
        seen += [b["title"] for b in page["items"]]
        cursor = page["next_cursor"]
        if cursor is None:
            break
    assert seen == titles[::-1]


async def test_la_une_mixes_pronos_and_briefs_by_time(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org()
    org_id = str(org.id)
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")

    await publish(hugo.client, org_id, question="Qui gagne le baby-foot ?")
    fake_clock.advance(timedelta(hours=1))
    await write(hugo.client, org.id, title="Le pot est vendredi")
    fake_clock.advance(timedelta(hours=1))
    # Written now, opened later: it takes its place when it opens, not when it was written.
    await publish(
        hugo.client,
        org_id,
        question="Le séminaire aura-t-il lieu ?",
        opens_at=in_hours(2),
        closes_at=in_hours(240),
    )
    fake_clock.advance(timedelta(hours=1))
    await publish(
        cami.client, org_id, question="Une proposition de Cami ?", closes_at=in_hours(240)
    )
    await write(hugo.client, org.id, title="La machine à café est réparée", layout="side")

    page = await front(cami.client, org.id)
    assert headlines([page["headline"], *page["stories"]]) == [
        "La machine à café est réparée",
        "Le pot est vendredi",
        "Qui gagne le baby-foot ?",
    ]
    assert [s["type"] for s in page["stories"]] == ["brief", "prono"]
    assert page["headline"]["brief"]["layout"] == "side"
    assert page["headline"]["published_at"] == page["headline"]["brief"]["published_at"]
    assert page["open_count"] == 1

    # The seminar opens, then the proposal is validated: both run before the older stories.
    fake_clock.advance(timedelta(hours=1))
    await advance_pronos()
    fake_clock.advance(timedelta(minutes=10))
    [proposal] = [
        p
        for p in (await hugo.client.get(f"/api/orgs/{org_id}/pronos?state=proposed")).json()[
            "items"
        ]
    ]
    response = await hugo.client.post(
        f"/api/orgs/{org_id}/pronos/{proposal['id']}/validate", json={}
    )
    assert response.status_code == 200, response.text
    page = await front(cami.client, org.id)
    assert headlines([page["headline"], *page["stories"]]) == [
        "Une proposition de Cami ?",
        "Le séminaire aura-t-il lieu ?",
        "La machine à café est réparée",
        "Le pot est vendredi",
        "Qui gagne le baby-foot ?",
    ]

    # A prono leaves la une when its bets close; a brief stays until newer stories push it off.
    fake_clock.advance(timedelta(days=4))
    await advance_pronos()
    page = await front(cami.client, org.id)
    assert headlines([page["headline"], *page["stories"]]) == [
        "Une proposition de Cami ?",
        "Le séminaire aura-t-il lieu ?",
        "La machine à café est réparée",
        "Le pot est vendredi",
    ]
    for n in range(12):
        await write(hugo.client, org.id, title=f"Brève numéro {n}")
        fake_clock.advance(timedelta(minutes=1))
    page = await front(cami.client, org.id)
    stories = headlines([page["headline"], *page["stories"]])
    assert len(stories) == 13
    assert stories[:2] == ["Brève numéro 11", "Brève numéro 10"]
    assert stories[-1] == "Une proposition de Cami ?"
    assert page["open_count"] == 2
