"""Pronos about the newsroom's people (kind `member`, « Qui… ? »): their answers are members,
readers, journalists or the editor, those the author picked and nobody else."""

from datetime import timedelta
from typing import Any

import pytest
from tests.conftest import MakeOrg, MakePerson
from tests.contract.test_data_rights import delete_me
from tests.contract.test_pronos import place, publish
from tests.contract.test_results import caches_match, close, url

from sibylle import clock

pytestmark = pytest.mark.contract


def people(*members: Any) -> dict[str, Any]:
    return {"kind": "member", "options": [], "member_ids": [str(m.member.id) for m in members]}


def option_of(prono: dict[str, Any], member: Any) -> str:
    return str(
        next(o["id"] for o in prono["options"] if o["member"]["id"] == str(member.member.id))
    )


async def test_a_prono_about_the_people_the_author_picked(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    ines = await person(org, "editor", "Inès")
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    await person(org, "reader", "Léo")

    prono = await publish(
        hugo.client, str(org.id), question="Qui arrivera en retard lundi ?", **people(cami, ines)
    )
    assert prono["kind"] == "member"
    # In the order picked; Hugo and Léo are not answers.
    assert [o["label"] for o in prono["options"]] == ["Cami", "Inès"]
    assert [(o["member"]["pseudo"], o["member"]["role"]) for o in prono["options"]] == [
        ("Cami", "reader"),
        ("Inès", "editor"),
    ]
    assert all(o["member"]["avatar"] for o in prono["options"])

    # La une shows the same answers, each with its person.
    une = (await cami.client.get(f"/api/orgs/{org.id}/front-page")).json()
    stories = [une["headline"], *une["stories"]]
    shown = next(
        s["prono"] for s in stories if s["type"] == "prono" and s["prono"]["id"] == prono["id"]
    )
    assert [o["member"]["pseudo"] for o in shown["options"]] == ["Cami", "Inès"]

    # A choice prono names nobody.
    choice = await publish(hugo.client, str(org.id))
    assert {o["member"] for o in choice["options"]} == {None}


async def test_the_people_picked_are_checked(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    other = await make_org("Autre rédaction")
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    stranger = await person(other, "reader", "Inconnu")
    zoe = await person(org, "reader", "Zoé")
    assert (await zoe.client.delete(f"/api/orgs/{org.id}/members/me")).status_code == 204

    async def refused(**body: Any) -> dict[str, str]:
        response = await hugo.client.post(
            f"/api/orgs/{org.id}/pronos",
            json={
                "kind": "member",
                "question": "Qui gagnera le quiz ?",
                "section_id": str(
                    (await hugo.client.get(f"/api/orgs/{org.id}/sections")).json()[0]["id"]
                ),
                "base_gain": 10,
                "closes_at": (clock.now() + timedelta(days=3)).isoformat(),
                **body,
            },
        )
        assert response.status_code == 422, response.text
        fields: dict[str, str] = response.json()["error"]["fields"]
        return fields

    assert (await refused(member_ids=[str(cami.member.id)]))["member_ids"] == "too_few"
    assert (await refused(member_ids=[]))["member_ids"] == "too_few"
    twice = [str(cami.member.id), str(cami.member.id)]
    assert (await refused(member_ids=twice))["member_ids"] == "invalid"
    outside = [str(cami.member.id), str(stranger.member.id)]
    assert (await refused(member_ids=outside))["member_ids"] == "unknown"
    gone = [str(cami.member.id), str(zoe.member.id)]
    assert (await refused(member_ids=gone))["member_ids"] == "unknown"
    typed = {"member_ids": [str(cami.member.id), str(leo.member.id)], "options": ["A", "B"]}
    assert (await refused(**typed))["options"] == "not_allowed"
    on_a_choice = {"kind": "choice", "options": ["A", "B"], "member_ids": [str(cami.member.id)]}
    assert (await refused(**on_a_choice))["member_ids"] == "not_allowed"


async def test_betting_on_a_person_and_their_result(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org(early_bird_pct=0)
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    prono = await publish(hugo.client, str(org.id), **people(cami, leo, hugo))

    # Anyone bets, on someone else or on themselves.
    response = await place(
        leo.client, str(org.id), prono["id"], option_id=option_of(prono, leo), stake=10
    )
    assert response.status_code == 201, response.text
    assert response.json()["answer"] == "Léo"
    await place(cami.client, str(org.id), prono["id"], option_id=option_of(prono, hugo), stake=10)
    detail = (await cami.client.get(url(org.id, prono["id"]))).json()
    assert {o["label"]: o["count"] for o in detail["options"]} == {"Cami": 0, "Léo": 1, "Hugo": 1}

    await close(fake_clock)
    resolved = await hugo.client.post(
        url(org.id, prono["id"], "resolve"), json={"correct_option_ids": [option_of(prono, leo)]}
    )
    assert resolved.status_code == 200, resolved.text
    edition = resolved.json()["special_edition"]
    assert edition["result"] == "Léo"
    assert [w["member"]["pseudo"] for w in edition["winners"]] == ["Léo"]
    assert (edition["pot"], edition["pot_lost"]) == (20, False)
    await caches_match(org.id)


async def test_a_new_pseudo_renames_the_answer(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    prono = await publish(hugo.client, str(org.id), **people(cami, leo))
    await place(hugo.client, str(org.id), prono["id"], option_id=option_of(prono, cami), stake=5)

    renamed = await cami.client.patch(f"/api/orgs/{org.id}/members/me", json={"pseudo": "Camille"})
    assert renamed.status_code == 200, renamed.text

    detail = (await hugo.client.get(url(org.id, prono["id"]))).json()
    assert [o["label"] for o in detail["options"]] == ["Camille", "Léo"]
    assert detail["my_bet"]["answer"] == "Camille"

    # A deleted account no longer shows its pseudo there either.
    assert (await delete_me(leo.client)).status_code == 204
    detail = (await hugo.client.get(url(org.id, prono["id"]))).json()
    assert [o["label"] for o in detail["options"]] == ["Camille", "Ancien membre"]


async def test_editing_the_people(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    zoe = await person(org, "reader", "Zoé")
    prono = await publish(hugo.client, str(org.id), **people(cami, leo))

    # Before the first bet, others can be picked; the history tells who.
    edited = await hugo.client.patch(
        url(org.id, prono["id"]), json={"member_ids": [str(zoe.member.id), str(cami.member.id)]}
    )
    assert edited.status_code == 200, edited.text
    assert [o["label"] for o in edited.json()["options"]] == ["Zoé", "Cami"]
    [change] = edited.json()["events"][-1]["data"]["changes"]
    assert change == {"field": "options", "before": ["Cami", "Léo"], "after": ["Zoé", "Cami"]}

    # From a choice to people, and back.
    choice = await publish(hugo.client, str(org.id))
    to_people = await hugo.client.patch(url(org.id, choice["id"]), json=people(cami, leo))
    assert to_people.status_code == 200, to_people.text
    assert [o["member"]["pseudo"] for o in to_people.json()["options"]] == ["Cami", "Léo"]
    back = await hugo.client.patch(
        url(org.id, choice["id"]), json={"kind": "choice", "options": ["Oui", "Peut-être"]}
    )
    assert back.status_code == 200, back.text
    assert [(o["label"], o["member"]) for o in back.json()["options"]] == [
        ("Oui", None),
        ("Peut-être", None),
    ]

    # Once someone bet, the people stay; one who left since stays an answer, and the prono can
    # still be reworded.
    await place(
        leo.client, str(org.id), prono["id"], option_id=option_of(edited.json(), zoe), stake=5
    )
    locked = await hugo.client.patch(
        url(org.id, prono["id"]), json={"member_ids": [str(leo.member.id), str(cami.member.id)]}
    )
    assert locked.status_code == 422
    assert locked.json()["error"]["fields"] == {"options": "locked_after_bets"}
    assert (await zoe.client.delete(f"/api/orgs/{org.id}/members/me")).status_code == 204
    reworded = await hugo.client.patch(
        url(org.id, prono["id"]), json={"question": "Qui finira le gâteau ?"}
    )
    assert reworded.status_code == 200, reworded.text
    assert [o["label"] for o in reworded.json()["options"]] == ["Zoé", "Cami"]


async def test_a_reader_proposes_a_prono_about_people(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    proposal = await publish(cami.client, str(org.id), **people(hugo, leo))
    assert proposal["state"] == "proposed"
    validated = await hugo.client.post(url(org.id, proposal["id"], "validate"), json={})
    assert validated.status_code == 200, validated.text
    assert validated.json()["state"] == "open"
    assert [o["label"] for o in validated.json()["options"]] == ["Hugo", "Léo"]
