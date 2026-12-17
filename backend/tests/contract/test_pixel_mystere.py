"""Pixel mystère over HTTP (US10, research.md J4): a drawing shows itself up to its end, 08:00
seven days after the day it started, or sooner once more than half of the players found; whoever
finds the word wins laurels by the pixels shown; the game ends when everyone found or at its end,
and the next drawing starts at 12:00, after the end it had when everyone found."""

import base64
import uuid
from datetime import datetime, timedelta
from typing import Any

import httpx
import pytest
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from tests.conftest import MakeOrg, MakePerson, Person
from tests.contract.test_game_schedule import record_events

from sibylle import clock
from sibylle.db.models import LedgerEntry, Membership, PixelPuzzle
from sibylle.db.session import transaction
from sibylle.domain.minigames import HIDDEN
from sibylle.domain.seasons import PARIS
from sibylle.worker.jobs import reveal_pixel_puzzles

pytestmark = pytest.mark.contract

# A 16 × 16 drawing: a band of colour 13 on a transparent background.
PIXELS = bytes([0] * 112 + [13] * 32 + [0] * 112)
DRAWING = {"size": 16, "palette": "base-v1", "pixels": base64.b64encode(PIXELS).decode()}


def pixel(org_id: object, path: str = "") -> str:
    return f"/api/orgs/{org_id}/games/pixel{path}"


async def post(
    person: Person,
    org_id: object,
    word: str = "Café",
    others: list[str] | None = None,
    **fields: Any,
) -> httpx.Response:
    return await person.client.post(
        pixel(org_id, "/puzzles"),
        json={"drawing": DRAWING, "word": word, "other_words": others or [], **fields},
    )


async def status(person: Person, org_id: object) -> dict[str, Any]:
    response = await person.client.get(pixel(org_id))
    assert response.status_code == 200, response.text
    data: dict[str, Any] = response.json()
    return data


async def guess(person: Person, org_id: object, word: str) -> httpx.Response:
    return await person.client.post(pixel(org_id, "/guesses"), json={"word": word})


def shown(state: dict[str, Any]) -> int:
    return sum(1 for value in base64.b64decode(state["revealed"]) if value != HIDDEN)


def paris(day: int, hour: int, minute: int = 0) -> datetime:
    return datetime(2026, 11, day, hour, minute, tzinfo=PARIS)


def at(text: str | None) -> datetime:
    assert text is not None
    return datetime.fromisoformat(text)


async def balance(person: Person) -> int:
    async with transaction() as session:
        member = await session.get(Membership, person.member.id)
        assert member is not None
        return member.balance


async def test_a_journalist_posts_a_drawing_and_it_starts(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    assert (await cami.client.get(pixel(org.id))).json() is None
    assert (await post(cami, org.id)).status_code == 403
    for word in ("x", "café2", "un mot bien trop long pour ce petit jeu"):
        refused = await post(hugo, org.id, word)
        assert refused.status_code == 422, word
        assert "word" in refused.json()["error"]["fields"]
    bad = await hugo.client.post(
        pixel(org.id, "/puzzles"), json={"drawing": {**DRAWING, "size": 8}, "word": "Café"}
    )
    assert bad.status_code == 422

    assert (await post(hugo, org.id)).status_code == 201
    state = await status(cami, org.id)
    assert (state["state"], state["size"], state["letters"]) == ("active", 16, 4)
    assert (state["spaces"], state["hyphens"], state["apostrophes"]) == (0, 0, 0)
    assert (state["guesses_left_today"], state["found_by_me"], state["mine"]) == (3, False, False)
    assert state["word"] is None and state["finds"] == []
    assert shown(state) == state["revealed_count"] <= 1
    assert state["masked"] is None
    assert state["gain_now"] == 50
    assert (await cami.client.get(f"/api/orgs/{org.id}/games")).json()["pixel"] == state

    # Its author sees the whole drawing and the word, and does not play.
    mine = await status(hugo, org.id)
    assert (mine["mine"], mine["word"], mine["guesses_left_today"]) == (True, "Café", 0)
    assert base64.b64decode(mine["revealed"]) == PIXELS
    refused = await guess(hugo, org.id, "café")
    assert refused.status_code == 403


async def test_three_guesses_a_day_and_the_first_finders_win(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    manon = await person(org, "reader", "Manon")
    await person(org, "reader", "Zoé")  # two finds of four players: not more than half
    await post(hugo, org.id)

    wrong = await guess(cami, org.id, "thé")
    assert wrong.json() == {
        "correct": False,
        "rank": None,
        "laurels": None,
        "guesses_left_today": 2,
    }
    right = await guess(cami, org.id, "cafe")
    assert right.json() == {"correct": True, "rank": 1, "laurels": 50, "guesses_left_today": 1}
    again = await guess(cami, org.id, "cafe")
    assert again.status_code == 409
    second = await guess(leo, org.id, "  CAFÉ ")
    assert (second.json()["rank"], second.json()["laurels"]) == (2, 50)
    assert (await balance(cami), await balance(leo)) == (150, 150)

    found = await status(cami, org.id)
    assert (found["found_by_me"], found["word"]) == (True, "Café")
    assert base64.b64decode(found["revealed"]) == PIXELS
    assert [(f["member"]["pseudo"], f["rank"]) for f in found["finds"]] == [("Cami", 1), ("Léo", 2)]
    still = await status(manon, org.id)
    assert still["word"] is None and shown(still) <= 1

    for word in ("thé", "lait", "sucre"):
        assert (await guess(manon, org.id, word)).json()["correct"] is False
    fourth = await guess(manon, org.id, "café")
    assert fourth.status_code == 409
    assert fourth.json()["error"]["code"] == "attempts_exhausted"
    # Tomorrow, three new guesses.
    fake_clock.set(datetime(2026, 11, 3, 8, 0, tzinfo=PARIS))
    third = await guess(manon, org.id, "café")
    assert (third.json()["rank"], third.json()["guesses_left_today"]) == (3, 2)
    # 22 hours later, 34 pixels of 256 show (22 of the 166 hours to Monday 9 at 08:00): the gain
    # is lower, the same for whoever finds then, 50 - 47 × 34/256 = 43.8.
    assert third.json()["laurels"] == 44
    assert await balance(manon) == 144


async def test_la_une_never_gives_the_drawing_nor_the_word_before_the_end(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    await person(org, "reader", "Léo")
    await post(hugo, org.id)
    assert (await guess(cami, org.id, "café")).json()["correct"] is True

    for who, flag in ((hugo, "mine"), (cami, "found_by_me")):
        response = await who.client.get(f"/api/orgs/{org.id}/games")
        home = response.json()["pixel"]
        assert home[flag] is True and home["state"] == "active"
        assert home["word"] is None
        assert "Café" not in response.text
        assert shown(home) == home["revealed_count"] <= 1
        assert base64.b64decode(home["revealed"]) != PIXELS
        assert home["masked"] is None
        # The game's own page still shows them the whole drawing and the word.
        page = await status(who, org.id)
        assert page["word"] == "Café" and base64.b64decode(page["revealed"]) == PIXELS


async def test_whoever_sees_the_whole_drawing_in_play_gets_it_as_the_others_see_it_too(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    manon = await person(org, "reader", "Manon")
    await post(hugo, org.id)
    assert (await guess(cami, org.id, "café")).json()["correct"] is True  # one of three
    # A day on, 38 pixels of 256 show.
    fake_clock.set(clock.now() + timedelta(days=1))

    looking = await status(leo, org.id)
    assert looking["masked"] is None and shown(looking) == looking["revealed_count"] == 38
    # Its author and whoever found it see the whole drawing, and the one the others see: as many
    # pixels as `revealed_count`, the others hidden.
    for who in (hugo, cami):
        state = await status(who, org.id)
        assert base64.b64decode(state["revealed"]) == PIXELS
        assert state["revealed_count"] == 38
        assert state["masked"] == looking["revealed"]
        newsroom = base64.b64decode(state["masked"])
        assert len(newsroom) == len(PIXELS)
        assert sum(1 for value in newsroom if value != HIDDEN) == 38
        assert all(value in (HIDDEN, PIXELS[i]) for i, value in enumerate(newsroom))

    # Once the game ended, everyone sees the whole drawing alone.
    for who in (leo, manon):
        assert (await guess(who, org.id, "café")).json()["correct"] is True
    for who in (hugo, cami, leo, manon):
        ended = await status(who, org.id)
        assert ended["state"] == "finished" and ended["masked"] is None
        assert base64.b64decode(ended["revealed"]) == PIXELS


async def test_who_drew_it_is_no_secret(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    ines = await person(org, "editor", "Inès")
    cami = await person(org, "reader", "Cami")
    await post(hugo, org.id, "Café")
    await post(ines, org.id, "Boule")

    def public(author: dict[str, Any]) -> bool:
        return set(author) >= {"id", "pseudo", "avatar", "role"} and not (
            {"first_name", "last_name", "email"} & set(author)
        )

    # On the game's page, for a player still looking as for its author, while in play.
    for who in (cami, hugo):
        state = await status(who, org.id)
        assert state["state"] == "active"
        assert (state["author"]["id"], state["author"]["pseudo"]) == (str(hugo.member.id), "Hugo")
        assert public(state["author"])
    assert (await status(cami, org.id))["word"] is None

    # In the queue, the drawing of another journalist too: its word and drawing stay hers.
    queue = (await hugo.client.get(pixel(org.id, "/puzzles"))).json()
    assert [(p["state"], p["author"]["pseudo"], p["word"]) for p in queue] == [
        ("active", "Hugo", "Café"),
        ("queued", "Inès", None),
    ]
    assert queue[1]["drawing"] is None and queue[1]["author"]["id"] == str(ines.member.id)
    assert all(public(p["author"]) for p in queue)


async def test_the_game_ends_when_everyone_else_found(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    await post(hugo, org.id)
    await guess(cami, org.id, "café")
    playing = await status(cami, org.id)
    assert (playing["state"], playing["next_start_at"]) == ("active", None)
    await guess(leo, org.id, "café")
    ended = await status(hugo, org.id)
    assert (ended["state"], ended["word"]) == ("finished", "Café")
    assert (await guess(leo, org.id, "café")).status_code == 409
    # It ends at once, on Monday at 10:00, and goes to the museum.
    assert near((await museum(leo, org.id))[0]["finished_at"], paris(2, 10))

    # But the next drawing waits as if not everyone had found: two of two is more than half, so
    # the end would have been the first 08:00 at least 24 hours on, Wednesday's, and the next
    # one starts at 12:00 that day. Not on Tuesday at 12:00, the first one 4 hours after.
    assert at(ended["next_start_at"]) == paris(4, 12)
    assert (await post(hugo, org.id, "Boule")).status_code == 201
    assert (await status(cami, org.id))["state"] == "finished"
    fake_clock.set(paris(3, 12))
    assert await reveal_pixel_puzzles() == 0
    fake_clock.set(paris(4, 11, 59))
    assert await reveal_pixel_puzzles() == 0
    fake_clock.set(paris(4, 12))
    assert await reveal_pixel_puzzles() == 1
    following = await status(cami, org.id)
    assert (following["state"], following["letters"], following["word"]) == ("active", 5, None)
    assert following["next_start_at"] is None


async def test_found_by_everyone_the_next_drawing_waits_for_the_end_it_had(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    manon = await person(org, "reader", "Manon")
    await post(hugo, org.id)
    await post(hugo, org.id, "Boule")

    # Tuesday at 15:00 two of three players find: the end comes to Thursday at 08:00.
    fake_clock.set(paris(3, 15))
    for who in (cami, leo):
        assert (await guess(who, org.id, "café")).json()["correct"] is True
    assert at((await status(manon, org.id))["ends_at"]) == paris(5, 8)
    # Wednesday at 07:00 Manon leaves: everyone left found, and the worker's next minute ends
    # the drawing there. The next one waits for Thursday at 12:00, 4 hours after the end it had,
    # not for Wednesday at 12:00.
    fake_clock.set(paris(4, 7))
    async with transaction() as session:
        await session.execute(
            update(Membership).where(Membership.id == manon.member.id).values(status="left")
        )
    assert await reveal_pixel_puzzles() == 1
    ended = await status(cami, org.id)
    assert (ended["state"], at(ended["next_start_at"])) == ("finished", paris(5, 12))
    assert near((await museum(cami, org.id))[0]["finished_at"], paris(4, 7))
    fake_clock.set(paris(4, 12))
    assert await reveal_pixel_puzzles() == 0
    fake_clock.set(paris(5, 12))
    assert await reveal_pixel_puzzles() == 1
    assert (await status(cami, org.id))["letters"] == 5


async def test_the_game_ends_when_every_pixel_shows(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    await post(hugo, org.id)
    await guess(cami, org.id, "café")  # one of two players: not more than half
    # Started on Monday at 10:00, the countdown runs to 08:00 seven days later, the end of its
    # round, when the last pixels show.
    opening = clock.now()
    state = await status(leo, org.id)
    assert (at(state["ends_at"]), state["rushed"]) == (paris(9, 8), False)
    assert (at(state["reveal_anchor_at"]) - opening) < timedelta(seconds=5)
    assert state["reveal_anchor_count"] == 0

    counts = []
    for day in (1, 2, 4, 6):
        fake_clock.set(opening + timedelta(days=day))
        await reveal_pixel_puzzles()
        await reveal_pixel_puzzles()  # twice changes nothing
        counts.append((await status(leo, org.id))["revealed_count"])
    # 256 × 24 / 166 hours = 37.01, and so on, rounded up.
    assert counts == [38, 75, 149, 223]
    # At the end, every pixel shows, finding pays 3 laurels, and the worker ends the drawing.
    fake_clock.set(paris(9, 8))
    last = await status(leo, org.id)
    assert (last["state"], last["revealed_count"], last["gain_now"]) == ("active", 256, 3)
    assert await reveal_pixel_puzzles() == 1
    ended = await status(leo, org.id)
    assert (ended["state"], ended["word"], ended["found_by_me"]) == ("finished", "Café", False)
    assert (ended["ends_at"], ended["reveal_anchor_at"], ended["rushed"]) == (None, None, False)
    assert base64.b64decode(ended["revealed"]) == PIXELS
    assert (await guess(leo, org.id, "café")).status_code == 409
    # It ended at 08:00 even when the worker comes a little later: the next one starts at 12:00.
    assert at((await museum(leo, org.id))[0]["finished_at"]) == paris(9, 8)
    assert at(ended["next_start_at"]) == paris(9, 12)


async def test_more_than_half_finding_brings_the_end_forward(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    players = [await person(org, "reader", name) for name in ("Cami", "Léo", "Manon")]
    cami, leo, manon = players
    await post(hugo, org.id)
    await post(hugo, org.id, "Boule")

    # Tuesday at 15:00, one of three players finds: the end stays Monday 9 at 08:00.
    fake_clock.set(paris(3, 15))
    await guess(cami, org.id, "café")
    before = await status(manon, org.id)
    assert (at(before["ends_at"]), before["rushed"]) == (paris(9, 8), False)
    # A second one: more than half found. The end comes forward to the first 08:00 at least 24
    # hours on, Thursday's, and the pixels go on from those showing: never one fewer.
    await guess(leo, org.id, "café")
    rushed = await status(manon, org.id)
    assert (at(rushed["ends_at"]), rushed["rushed"]) == (paris(5, 8), True)
    assert before["revealed_count"] <= rushed["reveal_anchor_count"] <= rushed["revealed_count"]
    assert rushed["revealed_count"] <= before["revealed_count"] + 1
    assert (await status(hugo, org.id))["rushed"] is True
    home = (await manon.client.get(f"/api/orgs/{org.id}/games")).json()["pixel"]
    assert (home["rushed"], home["ends_at"]) == (True, rushed["ends_at"])

    # The rule stays once applied, even if members come; the pixels speed up.
    await person(org, "reader", "Nina")
    await person(org, "reader", "Paul")
    fake_clock.set(paris(4, 15))
    await reveal_pixel_puzzles()
    later = await status(manon, org.id)
    assert (at(later["ends_at"]), later["rushed"]) == (paris(5, 8), True)
    # 24 of the 41 hours from Tuesday 15:00 to Thursday 08:00, from the 43 or 44 then:
    # 43 + 213 × 24/41 = 167.7.
    assert 168 <= later["revealed_count"] <= 169
    # Thursday at 08:00: every pixel shows, the gain is down to 3, and the drawing ends there.
    fake_clock.set(paris(5, 8))
    end = await status(manon, org.id)
    assert (end["revealed_count"], end["gain_now"]) == (256, 3)
    assert await reveal_pixel_puzzles() == 1
    assert (await status(manon, org.id))["state"] == "finished"
    # The next drawing starts at 12:00, 4 hours later.
    fake_clock.set(paris(5, 11, 59))
    assert await reveal_pixel_puzzles() == 0
    fake_clock.set(paris(5, 12))
    assert await reveal_pixel_puzzles() == 1
    following = await status(manon, org.id)
    assert (following["state"], following["letters"], following["rushed"]) == ("active", 5, False)
    assert at(following["ends_at"]) == paris(12, 8)


async def test_members_leaving_can_make_more_than_half(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    manon = await person(org, "reader", "Manon")
    zoe = await person(org, "reader", "Zoé")
    await post(hugo, org.id)
    for who in (cami, leo):
        assert (await guess(who, org.id, "café")).json()["correct"] is True
    assert (await status(manon, org.id))["rushed"] is False  # two of four

    # Wednesday at 07:00 Zoé leaves: two of three found, and the worker's next minute applies
    # the rule, Thursday at 08:00.
    fake_clock.set(paris(4, 7))
    async with transaction() as session:
        await session.execute(
            update(Membership).where(Membership.id == zoe.member.id).values(status="left")
        )
    assert await reveal_pixel_puzzles() == 1
    state = await status(manon, org.id)
    assert (at(state["ends_at"]), state["rushed"]) == (paris(5, 8), True)
    async with transaction() as session:
        puzzle = await session.get(PixelPuzzle, state["puzzle_id"])
        assert puzzle is not None and puzzle.rush_ends_at == paris(5, 8)


async def test_the_queue_is_for_journalists(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    ines = await person(org, "editor", "Inès")
    cami = await person(org, "reader", "Cami")
    await post(hugo, org.id, "Café")
    await post(hugo, org.id, "Boule")
    await post(ines, org.id, "Laurier")

    assert (await cami.client.get(pixel(org.id, "/puzzles"))).status_code == 403
    queue = (await hugo.client.get(pixel(org.id, "/puzzles"))).json()
    assert [(p["state"], p["mine"], p["word"]) for p in queue] == [
        ("active", True, "Café"),
        ("queued", True, "Boule"),
        ("queued", False, None),
    ]
    assert queue[2]["drawing"] is None and queue[1]["drawing"] == DRAWING
    assert [p["author"]["pseudo"] for p in queue] == ["Hugo", "Hugo", "Inès"]


async def test_players_are_told_the_spaces_hyphens_and_apostrophes(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    ines = await person(org, "editor", "Inès")
    # The spaces typed twice count once, and only the main word counts, not the others accepted.
    assert (await post(hugo, org.id, "  la   Réunion ", ["Réunion"])).status_code == 201
    assert (await post(hugo, org.id, "c’est-à-dire")).status_code == 201

    def shape(item: dict[str, Any]) -> tuple[int, int, int, int]:
        return (item["letters"], item["spaces"], item["hyphens"], item["apostrophes"])

    assert shape(await status(ines, org.id)) == (9, 1, 0, 0)
    games = (await ines.client.get(f"/api/orgs/{org.id}/games")).json()
    assert shape(games["pixel"]) == (9, 1, 0, 0)
    queue = (await ines.client.get(pixel(org.id, "/puzzles"))).json()
    assert [shape(item) for item in queue] == [(9, 1, 0, 0), (9, 0, 2, 1)]


async def test_a_newsroom_sees_only_its_own_game(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    other = await make_org("Autre Rédac")
    hugo = await person(org, "journalist", "Hugo")
    stranger = await person(other, "reader", "Inconnu")
    await post(hugo, org.id)
    assert (await stranger.client.get(pixel(org.id))).status_code == 404
    assert (await stranger.client.get(pixel(other.id))).json() is None


async def test_pixels_and_gain_follow_the_time_gone(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    await post(hugo, org.id)
    opening = clock.now()
    fake_clock.set(opening + timedelta(hours=84))  # half of the week
    state = await status(cami, org.id)
    assert 128 <= state["revealed_count"] <= 130 and shown(state) == state["revealed_count"]
    assert state["gain_now"] == 26
    # What the home card shows is the same, and a finder is told the gain paid.
    assert (await cami.client.get(f"/api/orgs/{org.id}/games")).json()["pixel"] == state
    right = await guess(cami, org.id, "café")
    assert right.json()["laurels"] == 26 == state["gain_now"]
    assert await balance(cami) == 126
    # The rank is kept but the gain does not depend on it.
    again = await guess(leo, org.id, "café")
    assert (again.json()["rank"], again.json()["laurels"]) == (2, 26)
    assert (await status(hugo, org.id))["gain_now"] is None


async def test_the_author_is_paid_25_at_the_start_then_up_to_25_as_the_players_find(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    players = [await person(org, "reader", name) for name in ("Cami", "Léo", "Manon", "Zoé")]
    cami = players[0]
    before = await balance(hugo)
    await post(hugo, org.id)
    assert await balance(hugo) == before + 25
    assert (await status(hugo, org.id))["author_earned"] == 25
    assert (await status(cami, org.id))["author_earned"] is None

    # A wrong word and the author's own answer pay nothing.
    await guess(cami, org.id, "thé")
    assert (await guess(hugo, org.id, "café")).status_code == 403
    assert await balance(hugo) == before + 25

    # 4 players: 7, 13, 19 then 25 owed after each find, paid as they come.
    paid = []
    for who in players:
        was = await balance(hugo)
        assert (await guess(who, org.id, "café")).json()["correct"] is True
        paid.append(await balance(hugo) - was)
        # A replayed answer is refused and pays nothing more.
        assert (await guess(who, org.id, "café")).status_code == 409
    assert paid == [7, 6, 6, 6]
    ended = await status(hugo, org.id)
    assert (ended["state"], ended["author_earned"]) == ("finished", 50)
    assert await balance(hugo) == before + 50
    async with transaction() as session:
        finds = (
            await session.scalars(
                select(LedgerEntry.reason)
                .where(
                    LedgerEntry.membership_id == hugo.member.id,
                    LedgerEntry.kind == "pixel_author_find",
                )
                .order_by(LedgerEntry.id)
            )
        ).all()
    assert finds == [f"pixel-find:{ended['puzzle_id']}:{rank}" for rank in (1, 2, 3, 4)]

    # Ending the game and the morning job pay no second bonus.
    fake_clock.set(clock.now() + timedelta(days=8))
    await reveal_pixel_puzzles()
    assert await balance(hugo) == before + 50


async def test_members_who_come_lower_the_author_s_share_without_taking_back(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    await post(hugo, org.id)
    before = await balance(hugo)
    await guess(cami, org.id, "café")  # 1 of 2 players: 13
    assert await balance(hugo) == before + 13

    # Two members come: 2 of 4 found owes 13, already paid; nothing is written.
    manon = await person(org, "reader", "Manon")
    await person(org, "reader", "Zoé")
    await guess(leo, org.id, "café")
    assert await balance(hugo) == before + 13
    async with transaction() as session:
        written = await session.scalar(
            select(func.count()).where(
                LedgerEntry.membership_id == hugo.member.id,
                LedgerEntry.kind == "pixel_author_find",
            )
        )
    assert written == 1
    # The next find pays the rest of 19.
    await guess(manon, org.id, "café")
    assert await balance(hugo) == before + 19
    assert (await status(hugo, org.id))["author_earned"] == 25 + 19


async def test_a_drawing_with_several_words_accepts_each_of_them(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    manon = await person(org, "reader", "Manon")

    # Refused: a bad other word, a duplicate once normalized, more than five words in all.
    for others in (
        ["x"],
        ["CAFE"],
        ["thé", "the"],
        ["a1"],
        ["un", "deux", "trois", "quatre", "cinq"],
    ):
        refused = await post(hugo, org.id, "Café", others)
        assert refused.status_code == 422, others
        assert "other_words" in refused.json()["error"]["fields"]
    created = await post(hugo, org.id, "Café", ["Expresso", " petit  noir ", "Jus", "Thé"])
    assert created.status_code == 201
    assert created.json()["words"] == ["Café", "Expresso", "petit noir", "Jus", "Thé"]

    # The others never see the list before they find the word.
    state = await status(cami, org.id)
    assert state["word"] is None and state["words"] is None
    assert (await status(hugo, org.id))["words"] == created.json()["words"]

    assert (await guess(cami, org.id, "tasse")).json()["correct"] is False
    first = await guess(cami, org.id, "expresso")
    assert (first.json()["correct"], first.json()["rank"]) == (True, 1)
    second = await guess(leo, org.id, "Petit Noir")
    assert (second.json()["correct"], second.json()["rank"]) == (True, 2)
    assert (await guess(cami, org.id, "café")).status_code == 409  # one find per member

    found = await status(cami, org.id)
    assert found["words"] == created.json()["words"] and found["word"] == "Café"
    assert (await status(manon, org.id))["words"] is None


async def museum(person: Person, org_id: object) -> list[dict[str, Any]]:
    response = await person.client.get(pixel(org_id, "/museum"))
    assert response.status_code == 200, response.text
    data: list[dict[str, Any]] = response.json()
    return data


def near(text: str, instant: datetime) -> bool:
    return abs(datetime.fromisoformat(text) - instant) < timedelta(seconds=5)


async def test_the_museum_shows_the_finished_drawings_latest_first(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    ines = await person(org, "editor", "Inès")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    assert await museum(cami, org.id) == []

    # Neither the drawing in play nor the one waiting: their words are still to find.
    await post(hugo, org.id, "Café", ["Expresso"])
    await post(ines, org.id, "Boule")
    await guess(cami, org.id, "café")
    await guess(leo, org.id, "café")
    response = await cami.client.get(pixel(org.id, "/museum"))
    assert response.json() == []
    assert "Café" not in response.text and "Boule" not in response.text

    # « Café », found by two of its three players, ends early with its last pixels, on Wednesday
    # at 08:00 (the rule of the half); « Boule » starts at 12:00.
    fake_clock.set(paris(4, 8, 1))
    await reveal_pixel_puzzles()
    cafe_end = paris(4, 8)
    assert [item["word"] for item in await museum(cami, org.id)] == ["Café"]
    fake_clock.set(paris(4, 12))
    assert await reveal_pixel_puzzles() == 1
    assert [item["word"] for item in await museum(cami, org.id)] == ["Café"]

    # Everyone but Inès finds « Boule », which ends at once; the next drawing waits for the end
    # it had, Friday at 08:00 by the rule of the half, then 12:00.
    for who in (hugo, cami, leo):
        assert (await guess(who, org.id, "boule")).json()["correct"] is True
    boule_end = clock.now()
    assert (await post(hugo, org.id, "Laurier")).json()["state"] == "queued"
    fake_clock.set(paris(6, 12))
    assert await reveal_pixel_puzzles() == 1

    response = await cami.client.get(pixel(org.id, "/museum"))
    assert response.status_code == 200
    assert "Laurier" not in response.text
    boule, cafe = response.json()
    assert (boule["word"], boule["author"]["pseudo"], boule["found_count"]) == ("Boule", "Inès", 3)
    assert (cafe["word"], cafe["author"]["pseudo"], cafe["found_count"]) == ("Café", "Hugo", 2)
    for item in (boule, cafe):
        assert (item["size"], item["drawing"], item["description"]) == (16, DRAWING, None)
        assert set(item["author"]) >= {"id", "pseudo", "avatar", "role"}
        assert not {"first_name", "last_name", "email"} & set(item["author"])
    assert near(boule["finished_at"], boule_end) and near(cafe["finished_at"], cafe_end)
    assert cafe["puzzle_id"] != boule["puzzle_id"]


async def test_the_museum_is_its_newsroom_s_own_and_open_to_all_its_members(
    make_org: MakeOrg, person: MakePerson, client: httpx.AsyncClient
) -> None:
    org = await make_org()
    other = await make_org("Autre Rédac")
    hugo = await person(org, "journalist", "Hugo")
    ines = await person(org, "editor", "Inès")
    cami = await person(org, "reader", "Cami")
    zoe = await person(other, "journalist", "Zoé")
    stranger = await person(other, "reader", "Inconnu")
    await post(hugo, org.id, "Café")
    for who in (ines, cami):
        await guess(who, org.id, "café")
    await post(zoe, other.id, "Boule")
    await guess(stranger, other.id, "boule")

    assert [item["word"] for item in await museum(cami, org.id)] == ["Café"]
    assert [item["word"] for item in await museum(stranger, other.id)] == ["Boule"]
    # Not a member: the newsroom stays out of sight, as everywhere else.
    refused = await stranger.client.get(pixel(org.id, "/museum"))
    assert refused.status_code == 404
    assert "Café" not in refused.text
    assert (await client.get(pixel(org.id, "/museum"))).status_code == 401

    # A week without Pixel mystère, the museum stays open, to the readers too.
    planned = await ines.client.put(
        f"/api/orgs/{org.id}/games/schedule/weeks/2026-11-02", json={"games": ["runner"]}
    )
    assert planned.status_code == 200, planned.text
    assert (await ines.client.get(f"/api/orgs/{org.id}/games")).json()["scheduled"] == ["runner"]
    assert [item["word"] for item in await museum(cami, org.id)] == ["Café"]


# The author's description (card #113): a short caption, optional, plain text.
CAPTION = "Un petit noir au comptoir,\nle matin avant le bouclage."


async def test_a_drawing_is_posted_with_or_without_a_description(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")

    # The spaces around go, the line breaks stay.
    posted = await post(hugo, org.id, "Café", description=f"  {CAPTION}\n\n ")
    assert posted.status_code == 201, posted.text
    assert posted.json()["description"] == CAPTION
    assert (await status(hugo, org.id))["description"] == CAPTION

    # Without one, empty, with only spaces or null: none.
    for word, fields in (
        ("Boule", {}),
        ("Laurier", {"description": ""}),
        ("Sapin", {"description": " \n "}),
        ("Neige", {"description": None}),
    ):
        posted = await post(hugo, org.id, word, **fields)
        assert posted.status_code == 201, posted.text
        assert (posted.json()["state"], posted.json()["description"]) == ("queued", None)
    queue = (await hugo.client.get(pixel(org.id, "/puzzles"))).json()
    assert [(p["word"], p["description"]) for p in queue] == [
        ("Café", CAPTION),
        ("Boule", None),
        ("Laurier", None),
        ("Sapin", None),
        ("Neige", None),
    ]


@pytest.mark.parametrize("text", ["x" * 281, " " + "é" * 281 + " "])
async def test_a_description_is_280_characters_at_most(
    make_org: MakeOrg, person: MakePerson, text: str
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    refused = await post(hugo, org.id, description=text)
    assert refused.status_code == 422
    assert refused.json()["error"]["code"] == "validation_error"
    assert refused.json()["error"]["fields"] == {"description": "string_too_long"}
    assert (await hugo.client.get(pixel(org.id))).json() is None

    # 280 characters pass, the spaces around not counted.
    posted = await post(hugo, org.id, description=f"  {'é' * 280}\n")
    assert posted.status_code == 201, posted.text
    assert posted.json()["description"] == "é" * 280


async def test_the_database_keeps_the_description_s_limit(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    assert (await post(hugo, org.id)).status_code == 201
    with pytest.raises(IntegrityError, match="ck_pixel_puzzles_description_length"):
        async with transaction() as session:
            await session.execute(
                update(PixelPuzzle)
                .where(PixelPuzzle.org_id == org.id)
                .values(description="x" * 281)
            )


async def test_everyone_reads_the_description_from_the_start(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    ines = await person(org, "editor", "Inès")
    cami = await person(org, "reader", "Cami")
    await post(hugo, org.id, "Café", description=CAPTION)

    # A player still looking reads it with the drawing, on the game's page as on la une, while
    # the word stays to find.
    state = await status(cami, org.id)
    assert (state["state"], state["found_by_me"], state["word"]) == ("active", False, None)
    assert state["description"] == CAPTION
    assert (await cami.client.get(f"/api/orgs/{org.id}/games")).json()["pixel"] == state

    # In the queue, only its author reads it, as the word: the drawings to come stay a surprise.
    await post(ines, org.id, "Boule", description="Ronde comme le monde.")
    response = await hugo.client.get(pixel(org.id, "/puzzles"))
    assert [(p["author"]["pseudo"], p["description"]) for p in response.json()] == [
        ("Hugo", CAPTION),
        ("Inès", None),
    ]
    assert "Ronde" not in response.text
    queue = (await ines.client.get(pixel(org.id, "/puzzles"))).json()
    assert [(p["author"]["pseudo"], p["description"]) for p in queue] == [
        ("Hugo", None),
        ("Inès", "Ronde comme le monde."),
    ]

    # Once everyone found, the museum shows it with the word.
    for who in (ines, cami):
        assert (await guess(who, org.id, "café")).json()["correct"] is True
    [cafe] = await museum(cami, org.id)
    assert (cafe["word"], cafe["description"]) == ("Café", CAPTION)
    assert (await status(cami, org.id))["description"] == CAPTION


# Changing a drawing once posted (card #114): all of it while it waits, only its description in
# play, nothing once over, and only by its author.

# A 32 × 32 drawing: a band of colour 9 on a transparent background.
BIG_PIXELS = bytes([0] * 480 + [9] * 64 + [0] * 480)
BIG_DRAWING = {"size": 32, "palette": "base-v1", "pixels": base64.b64encode(BIG_PIXELS).decode()}


async def edit(person: Person, org_id: object, puzzle_id: object, **fields: Any) -> httpx.Response:
    return await person.client.patch(pixel(org_id, f"/puzzles/{puzzle_id}"), json=fields)


async def mine(person: Person, org_id: object, puzzle_id: object) -> dict[str, Any]:
    """The drawing as its author sees it in the queue."""
    queue = (await person.client.get(pixel(org_id, "/puzzles"))).json()
    item: dict[str, Any] = next(p for p in queue if p["puzzle_id"] == str(puzzle_id))
    return item


async def test_its_author_changes_all_of_a_drawing_while_it_waits(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    await post(hugo, org.id, "Café")
    waiting = (await post(hugo, org.id, "Boule", ["Bille"], description=CAPTION)).json()
    assert waiting["state"] == "queued"
    puzzle_id = waiting["puzzle_id"]

    # The drawing, its size too, the words and the description, all at once, tidied as posted.
    changed = await edit(
        hugo,
        org.id,
        puzzle_id,
        drawing=BIG_DRAWING,
        word=" Sapin ",
        other_words=["Épicéa", "  arbre de  noël "],
        description="  Le sapin de la rédaction.\n",
    )
    assert changed.status_code == 200, changed.text
    item = changed.json()
    assert (item["puzzle_id"], item["state"], item["size"]) == (puzzle_id, "queued", 32)
    assert (item["mine"], item["drawing"], item["created_at"]) == (
        True,
        BIG_DRAWING,
        waiting["created_at"],
    )
    assert (item["word"], item["words"], item["letters"]) == (
        "Sapin",
        ["Sapin", "Épicéa", "arbre de noël"],
        5,
    )
    assert item["description"] == "Le sapin de la rédaction."
    # It keeps its place in the queue.
    queue = (await hugo.client.get(pixel(org.id, "/puzzles"))).json()
    assert [p["puzzle_id"] for p in queue][1:] == [puzzle_id] and queue[1] == item
    # Its pixels will show in a new order, each of the 1 024 once.
    async with transaction() as session:
        stored = await session.get(PixelPuzzle, uuid.UUID(puzzle_id))
        assert stored is not None
        order = stored.reveal_order
        assert sorted(int.from_bytes(order[i : i + 2]) for i in range(0, len(order), 2)) == list(
            range(32 * 32)
        )

    # The fields left out stay as they are: the main word alone keeps the other words, the other
    # words alone the main word. A null or empty description is none.
    alone = await edit(hugo, org.id, puzzle_id, word="Neige")
    assert alone.json()["words"] == ["Neige", "Épicéa", "arbre de noël"]
    others = await edit(hugo, org.id, puzzle_id, other_words=["Flocon"])
    assert others.json()["words"] == ["Neige", "Flocon"]
    for description in (None, " \n "):
        removed = (await edit(hugo, org.id, puzzle_id, description=description)).json()
        assert (removed["description"], removed["drawing"], removed["words"]) == (
            None,
            BIG_DRAWING,
            ["Neige", "Flocon"],
        )
    last = (await edit(hugo, org.id, puzzle_id, description="Tombée du ciel.")).json()
    nothing = await edit(hugo, org.id, puzzle_id)
    assert nothing.status_code == 200 and nothing.json() == last
    assert await mine(hugo, org.id, puzzle_id) == last

    # It plays as changed: once everyone found the drawing in play, it starts on Wednesday at
    # 12:00, 32 × 32, and takes its new words only.
    for who in (cami, leo):
        assert (await guess(who, org.id, "café")).json()["correct"] is True
    fake_clock.set(paris(4, 12))
    assert await reveal_pixel_puzzles() == 1
    state = await status(cami, org.id)
    assert (state["puzzle_id"], state["state"], state["size"], state["letters"]) == (
        puzzle_id,
        "active",
        32,
        5,
    )
    assert state["description"] == "Tombée du ciel."
    assert len(base64.b64decode(state["revealed"])) == 32 * 32
    assert (await guess(cami, org.id, "boule")).json()["correct"] is False
    assert (await guess(cami, org.id, "flocon")).json()["correct"] is True
    assert base64.b64decode((await status(cami, org.id))["revealed"]) == BIG_PIXELS


async def test_only_its_author_changes_a_drawing(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    other = await make_org("Autre Rédac")
    hugo = await person(org, "journalist", "Hugo")
    zoe = await person(org, "journalist", "Zoé")
    ines = await person(org, "editor", "Inès")
    cami = await person(org, "reader", "Cami")
    stranger = await person(other, "editor", "Inconnu")
    playing = (await post(hugo, org.id, "Café")).json()
    waiting = (await post(hugo, org.id, "Boule")).json()
    assert (playing["state"], waiting["state"]) == ("active", "queued")

    # Another journalist, the editor too, or a reader: 403, in play as waiting.
    for who in (zoe, ines, cami):
        for puzzle in (playing, waiting):
            refused = await edit(who, org.id, puzzle["puzzle_id"], description="À moi.")
            assert refused.status_code == 403, who.member.pseudo
            assert refused.json()["error"]["code"] == "forbidden"
    refused = await edit(ines, org.id, waiting["puzzle_id"], word="Bille")
    assert refused.status_code == 403
    # Another newsroom's, or none: 404.
    assert (await edit(stranger, org.id, waiting["puzzle_id"], word="Bille")).status_code == 404
    assert (await edit(stranger, other.id, waiting["puzzle_id"], word="Bille")).status_code == 404
    assert (await edit(hugo, org.id, uuid.uuid4(), word="Bille")).status_code == 404

    assert (await status(cami, org.id))["description"] is None
    assert await mine(hugo, org.id, waiting["puzzle_id"]) == waiting


async def test_in_play_only_the_description_changes(
    make_org: MakeOrg, person: MakePerson, monkeypatch: pytest.MonkeyPatch
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    playing = (await post(hugo, org.id, "Café", ["Expresso"], description=CAPTION)).json()
    assert playing["state"] == "active"
    puzzle_id = playing["puzzle_id"]
    assert (await guess(cami, org.id, "café")).json()["correct"] is True

    # Its description: everyone reads the new one, and the screens are told.
    events = record_events(monkeypatch)
    changed = await edit(hugo, org.id, puzzle_id, description="  Serré, sans sucre. ")
    assert changed.status_code == 200, changed.text
    assert (changed.json()["state"], changed.json()["description"]) == (
        "active",
        "Serré, sans sucre.",
    )
    assert (await status(leo, org.id))["description"] == "Serré, sans sucre."
    assert events == [("games.pixel.edited", {"puzzle_id": puzzle_id})]

    # Not the rest: pixels show and a player found. Even unchanged, even with the description.
    for fields in (
        {"word": "Thé"},
        {"word": "Café"},
        {"other_words": []},
        {"drawing": BIG_DRAWING},
        {"drawing": DRAWING, "word": "Thé", "description": "Un thé ?"},
    ):
        refused = await edit(hugo, org.id, puzzle_id, **fields)
        assert refused.status_code == 422, fields
        assert refused.json()["error"]["code"] == "validation_error"
        assert refused.json()["error"]["fields"] == {
            name: "locked" for name in fields if name != "description"
        }
    state = await status(hugo, org.id)
    assert (state["words"], state["size"], state["description"]) == (
        ["Café", "Expresso"],
        16,
        "Serré, sans sucre.",
    )
    assert base64.b64decode(state["revealed"]) == PIXELS
    assert (await guess(leo, org.id, "thé")).json()["correct"] is False

    # Removed, or given again as it is, which tells nobody.
    del events[:]
    assert (await edit(hugo, org.id, puzzle_id, description="")).json()["description"] is None
    assert (await edit(hugo, org.id, puzzle_id, description=None)).status_code == 200
    assert events == [("games.pixel.edited", {"puzzle_id": puzzle_id})]
    assert (await status(cami, org.id))["description"] is None


async def test_a_finished_drawing_no_longer_changes(make_org: MakeOrg, person: MakePerson) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    ines = await person(org, "editor", "Inès")
    cami = await person(org, "reader", "Cami")
    puzzle_id = (await post(hugo, org.id, "Café", description=CAPTION)).json()["puzzle_id"]
    for who in (ines, cami):
        assert (await guess(who, org.id, "café")).json()["correct"] is True
    assert (await status(hugo, org.id))["state"] == "finished"

    for fields in ({"description": "Trop tard."}, {"description": None}, {"word": "Thé"}):
        refused = await edit(hugo, org.id, puzzle_id, **fields)
        assert refused.status_code == 409, fields
        assert refused.json()["error"]["code"] == "invalid_state"
    # Nor anyone else's, still: 403.
    assert (await edit(ines, org.id, puzzle_id, description="À moi.")).status_code == 403
    [cafe] = await museum(cami, org.id)
    assert (cafe["word"], cafe["description"]) == ("Café", CAPTION)


async def test_a_change_is_checked_as_a_drawing_posted(
    make_org: MakeOrg, person: MakePerson
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    await post(hugo, org.id, "Café")
    waiting = (await post(hugo, org.id, "Boule", ["Bille"], description=CAPTION)).json()
    # Colour 40, a vivid one, which Hugo did not unlock.
    vivid = base64.b64encode(bytes([40] + [0] * 255)).decode()

    for fields, field in (
        ({"word": "x"}, "word"),
        ({"word": "café2"}, "word"),
        ({"word": "un mot bien trop long pour ce petit jeu"}, "word"),
        # Twice once normalized, with the other words kept or given.
        ({"word": "BILLE"}, "other_words"),
        ({"other_words": ["boule"]}, "other_words"),
        ({"other_words": ["thé", "the"]}, "other_words"),
        ({"other_words": ["a1"]}, "other_words"),
        ({"other_words": ["un", "deux", "trois", "quatre", "cinq"]}, "other_words"),
        ({"drawing": {**DRAWING, "size": 8}}, "drawing"),
        ({"drawing": {**DRAWING, "pixels": vivid}}, "drawing"),
        ({"drawing": {**BIG_DRAWING, "size": 16}}, "drawing"),
        ({"description": "x" * 281}, "description"),
        # A drawing always has its pixels and its words: null is no change of them.
        ({"word": None}, "body"),
        ({"other_words": None}, "body"),
        ({"drawing": None}, "body"),
    ):
        refused = await edit(hugo, org.id, waiting["puzzle_id"], **fields)
        assert refused.status_code == 422, fields
        assert refused.json()["error"]["code"] == "validation_error"
        assert [name.split(".")[0] for name in refused.json()["error"]["fields"]] == [field]
    # A refused change changes nothing, even what it held that was right.
    refused = await edit(hugo, org.id, waiting["puzzle_id"], word="Sapin", other_words=["a1"])
    assert refused.status_code == 422
    assert await mine(hugo, org.id, waiting["puzzle_id"]) == waiting
