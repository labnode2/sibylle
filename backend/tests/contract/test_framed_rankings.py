"""The frame and the animation of a member's press card follow their avatar into every list
that shows it: la une's top, the full ranking, the race's week, Wordle's day, and Pixel mystère's
finders and author, as the newsroom's list of members already shows them."""

from typing import Any

import pytest
from tests.conftest import MakeOrg, MakePerson, Person
from tests.contract.helpers import give_coins
from tests.contract.test_front_page import front
from tests.contract.test_pixel_mystere import guess as pixel_guess
from tests.contract.test_pixel_mystere import post
from tests.contract.test_pixel_mystere import status as pixel_status
from tests.contract.test_profile_collection import buy, catalog, org_url
from tests.contract.test_runner import play, runner
from tests.contract.test_wordle import guess as wordle_guess
from tests.contract.test_wordle import status as wordle_status
from tests.contract.test_wordle import the_word

from sibylle import clock

pytestmark = pytest.mark.contract


async def wear(person: Person, org_id: object, frame: str, animation: str | None = None) -> None:
    """Buys the frame and the animation from the collection, then wears them."""
    await give_coins(person.member, 5000)
    items = await catalog(person.client, org_id)
    worn: dict[str, Any] = {"avatar_frame_item_id": items[frame]["item"]["id"]}
    if animation:
        worn["avatar_animation_item_id"] = items[animation]["item"]["id"]
    for key in (frame, animation):
        if key:
            assert (await buy(person.client, org_id, key)).status_code == 201
    response = await person.client.patch(org_url(org_id, "/members/me"), json=worn)
    assert response.status_code == 200, response.text


def looks(rows: list[dict[str, Any]], key: str = "member") -> dict[str, tuple[Any, Any]]:
    """Each member of the list, by pseudo: their frame and their animation."""
    return {row[key]["pseudo"]: (row[key]["frame"], row[key]["animation"]) for row in rows}


async def test_every_ranking_shows_the_frame_and_the_animation(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    await wear(cami, org.id, "frame-vine", "animation-sparkles")
    await wear(hugo, org.id, "frame-ink")
    cami_looks = ("frame-vine", "animation-sparkles")

    # La une's top and the full ranking, as Léo, who wears nothing, sees them.
    top = looks((await front(leo.client, org.id))["leaderboard_top"])
    assert (top["Cami"], top["Hugo"], top["Léo"]) == (cami_looks, ("frame-ink", None), (None, None))
    response = await leo.client.get(
        f"/api/orgs/{org.id}/leaderboard", params={"metric": "laurels", "period": "all_time"}
    )
    assert response.status_code == 200, response.text
    assert looks(response.json()["rows"])["Cami"] == cami_looks

    # The race's week.
    await play(cami, org.id, 120, fake_clock)
    assert looks((await runner(leo, org.id))["top"])["Cami"] == cami_looks

    # Wordle's day, once Cami's game is over.
    answer = await the_word(cami, org.id)
    assert (await wordle_guess(cami, org.id, answer)).status_code == 200
    assert looks((await wordle_status(leo, org.id))["ranking"])["Cami"] == cami_looks

    # Pixel mystère: who found the word, and who drew it.
    assert (await post(hugo, org.id)).status_code == 201
    assert (await pixel_guess(cami, org.id, "café")).json()["correct"] is True
    game = await pixel_status(leo, org.id)
    assert looks(game["finds"])["Cami"] == cami_looks
    assert (game["author"]["frame"], game["author"]["animation"]) == ("frame-ink", None)
