"""A prono's description (card #108): context, precise rules or a source under the question, on
its page only. Optional, 1 000 characters at most once the spaces around are gone, none when
empty; it changes at any time, even after the first bets, and its history keeps each change."""

import uuid
from typing import Any

import pytest
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from tests.conftest import MakeOrg, MakePerson
from tests.contract.test_prono_edits import edit, edits, published, read
from tests.contract.test_pronos import place, publish

from sibylle.db.models import Prono
from sibylle.db.session import transaction

pytestmark = pytest.mark.contract

RULES = "Score à la fin du temps réglementaire.\nSource : le site de la Ligue."


async def test_a_prono_is_written_with_or_without_a_description(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")

    # The spaces around go, the line breaks stay.
    described = await published(hugo.client, str(org.id), description=f"  {RULES}\n\n ")
    assert described["description"] == RULES
    assert (await read(cami.client, described))["description"] == RULES

    # Without one, or with only spaces: none.
    assert (await publish(hugo.client, str(org.id)))["description"] is None
    assert (await publish(hugo.client, str(org.id), description=" \n "))["description"] is None
    assert (await publish(hugo.client, str(org.id), description=None))["description"] is None

    # A reader's proposal has one too.
    proposal = await publish(cami.client, str(org.id), description="Vu dans le journal.")
    assert (proposal["state"], proposal["description"]) == ("proposed", "Vu dans le journal.")

    # On the page only: never in the lists.
    listed = (await cami.client.get(f"/api/orgs/{org.id}/pronos")).json()["items"]
    assert listed and all("description" not in item for item in listed)


async def test_the_description_changes_after_the_bets(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    ines = await person(org, "editor", "Inès")
    cami = await person(org, "reader", "Cami")
    prono = await published(hugo.client, str(org.id))
    nice = prono["options"][0]["id"]
    assert (
        await place(cami.client, str(org.id), prono["id"], option_id=nice, stake=10)
    ).status_code == 201
    assert "description" not in (await read(hugo.client, prono))["locked_fields"]

    changed = await edit(hugo.client, prono, description=f"{RULES}  ")
    assert changed.status_code == 200, changed.text
    assert changed.json()["description"] == RULES
    # The bets stay as they were.
    assert (changed.json()["bet_count"], changed.json()["pot"]) == (1, 10)

    # The same text again changes nothing, and writes no history.
    assert (await edit(hugo.client, prono, description=f" {RULES}")).status_code == 200
    assert len(edits(await read(cami.client, prono))) == 1

    # Reworded by the editor, then taken away with an empty text.
    reworded = "Score à la fin du temps réglementaire, prolongations exclues."
    assert (await edit(ines.client, prono, description=reworded)).status_code == 200
    assert (await edit(ines.client, prono, description="   ")).status_code == 200
    detail = await read(cami.client, prono)
    assert detail["description"] is None

    # Every member reads each change, before and after.
    assert [(e["by"]["pseudo"], e["data"]["changes"]) for e in edits(detail)] == [
        ("Hugo", [{"field": "description", "before": None, "after": RULES}]),
        ("Inès", [{"field": "description", "before": RULES, "after": reworded}]),
        ("Inès", [{"field": "description", "before": reworded, "after": None}]),
    ]


async def test_the_description_comes_first_in_the_history(
    make_org: MakeOrg, person: MakePerson
) -> None:
    """After the question, before the rest: the order of the form."""
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    prono = await published(hugo.client, str(org.id), description="Avant.")
    changed = await edit(
        hugo.client,
        prono,
        link_url="https://exemple.fr/derby",
        description="Après.",
        question="Nice ou Monaco dimanche ?",
    )
    assert changed.status_code == 200, changed.text
    [edited] = edits(changed.json())
    assert [c["field"] for c in edited["data"]["changes"]] == [
        "question",
        "description",
        "link_url",
    ]


@pytest.mark.parametrize("text", ["x" * 1001, " " + "é" * 1001 + " "])
async def test_a_description_is_1000_characters_at_most(
    make_org: MakeOrg, person: MakePerson, text: str
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist")
    body: dict[str, Any] = {
        "kind": "yes_no",
        "question": "Nice gagne samedi ?",
        "section_id": (await hugo.client.get(f"/api/orgs/{org.id}/sections")).json()[0]["id"],
        "base_gain": 20,
        "open_ended": False,
        "closes_at": "2099-01-01T12:00:00+00:00",
    }
    refused = await hugo.client.post(
        f"/api/orgs/{org.id}/pronos", json=body | {"description": text}
    )
    assert refused.status_code == 422
    assert refused.json()["error"]["code"] == "validation_error"
    assert list(refused.json()["error"]["fields"]) == ["description"]

    # 1 000 characters pass, the spaces around not counted.
    prono = await published(hugo.client, str(org.id), description=f"  {'x' * 1000}\n")
    assert prono["description"] == "x" * 1000
    refused = await edit(hugo.client, prono, description=text)
    assert refused.status_code == 422
    assert list(refused.json()["error"]["fields"]) == ["description"]
    assert (await read(hugo.client, prono))["description"] == "x" * 1000


async def test_the_database_keeps_the_limit(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist")
    prono = await publish(hugo.client, str(org.id))
    with pytest.raises(IntegrityError, match="ck_pronos_description_length"):
        async with transaction() as session:
            await session.execute(
                update(Prono)
                .where(Prono.id == uuid.UUID(prono["id"]))
                .values(description="x" * 1001)
            )
