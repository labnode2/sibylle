"""La roue de la fortune over HTTP (domain/wheel.py): one free spin a day and the spins kept, what
each sector and the chest give, the coupons a purchase uses, the Wordle won twice, and the
Scoop: its numbered plaque, the paparazzi flash (one member of the newsroom at a time), coins
and a round on the house for the newsroom; and the wheel hidden by FEATURE_WHEEL."""

from collections.abc import Iterator
from datetime import datetime
from pathlib import Path
from typing import Any

import httpx
import pytest
from sqlalchemy import select
from tests.conftest import MakeOrg, MakePerson, Person
from tests.contract.helpers import give_coins
from tests.contract.test_wordle import balance, guess, the_word, wrong_words

from sibylle import clock
from sibylle.config import get_settings
from sibylle.db.models import CatalogItem, LedgerEntry, Membership, OwnedItem, WheelCoupon
from sibylle.db.session import transaction
from sibylle.domain.seasons import PARIS
from sibylle.domain.wheel import SECTORS, Prize, Slice, parse_outcome
from sibylle.services import wheel

pytestmark = pytest.mark.contract

MORNING = datetime(2026, 11, 16, 9, 0, tzinfo=PARIS)
NEXT_MORNING = datetime(2026, 11, 17, 9, 0, tzinfo=PARIS)


def show_wheel(monkeypatch: pytest.MonkeyPatch, shown: bool) -> None:
    monkeypatch.setenv("FEATURE_WHEEL", "true" if shown else "false")
    get_settings.cache_clear()


@pytest.fixture(autouse=True)
def _wheel_shown(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    """The wheel is on for these tests, as a features file shows it."""
    show_wheel(monkeypatch, True)
    yield
    get_settings.cache_clear()


@pytest.fixture
def rigged(monkeypatch: pytest.MonkeyPatch) -> Iterator[list[str]]:
    """The outcomes the next spins give, in order (`laurel`, `chest:scoop`…): each test says
    every one it draws."""
    queue: list[str] = []

    def draw() -> tuple[int, Prize | None]:
        return parse_outcome(queue.pop(0))

    monkeypatch.setattr(wheel, "draw", draw)
    yield queue


def url(org_id: object, path: str = "") -> str:
    return f"/api/orgs/{org_id}/games/wheel{path}"


async def spin(person: Person, org_id: object) -> httpx.Response:
    return await person.client.post(url(org_id, "/spins"))


async def spun(person: Person, org_id: object) -> dict[str, Any]:
    response = await spin(person, org_id)
    assert response.status_code == 201, response.text
    data: dict[str, Any] = response.json()
    return data


async def wheel_status(person: Person, org_id: object) -> dict[str, Any]:
    response = await person.client.get(url(org_id))
    assert response.status_code == 200, response.text
    data: dict[str, Any] = response.json()
    return data


async def member(person: Person) -> Membership:
    async with transaction() as session:
        found = await session.get(Membership, person.member.id)
        assert found is not None
        return found


async def catalog(person: Person, org_id: object) -> dict[str, dict[str, Any]]:
    response = await person.client.get(f"/api/orgs/{org_id}/catalog")
    assert response.status_code == 200, response.text
    return {entry["item"]["key"]: entry for entry in response.json()}


async def test_hidden_until_its_features_file_shows_it(
    make_org: MakeOrg, person: MakePerson, monkeypatch: pytest.MonkeyPatch, rigged: list[str]
) -> None:
    org = await make_org()
    cami = await person(org, "reader", "Cami")
    assert (await cami.client.get("/api/features")).json() == {"wheel": True}

    show_wheel(monkeypatch, False)
    assert (await cami.client.get("/api/features")).json() == {"wheel": False}
    for response in (
        await cami.client.get(url(org.id)),
        await spin(cami, org.id),
        await cami.client.get(url(org.id, "/force")),
    ):
        assert response.status_code == 404, response.text
        assert response.json()["error"]["code"] == "not_found"
    games = (await cami.client.get(f"/api/orgs/{org.id}/games")).json()
    assert games["wheel"] is None
    assert (await member(cami)).wheel_spins == 0


async def test_one_free_spin_a_day_then_the_spins_kept(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock, rigged: list[str]
) -> None:
    fake_clock.set(MORNING)
    org = await make_org()
    cami = await person(org, "reader", "Cami")
    state = await wheel_status(cami, org.id)
    assert (state["free_spin"], state["spins"], state["wordle_doubles"]) == (True, 0, 0)
    assert state["next_free_at"] == "2026-11-16T23:00:00Z"
    assert sum(sector["weight"] for sector in state["sectors"]) == 1000
    assert [sector["slice"] for sector in state["sectors"]] == [s.slice for s in SECTORS]
    assert sum(prize["weight"] for prize in state["chest"]) == 16
    games = (await cami.client.get(f"/api/orgs/{org.id}/games")).json()
    assert games["wheel"] == {"free_spin": True, "spins": 0}

    rigged.extend(["respin", "coins", "laurel"])
    first = await spun(cami, org.id)
    assert (first["slice"], first["prize"], first["reward"]["spins"]) == ("respin", None, 1)
    assert SECTORS[first["sector"]].slice is Slice.RESPIN
    assert (first["status"]["free_spin"], first["status"]["spins"]) == (False, 1)
    second = await spun(cami, org.id)
    assert second["slice"] == "coins"
    assert (second["status"]["free_spin"], second["status"]["spins"]) == (False, 0)

    refused = await spin(cami, org.id)
    assert (refused.status_code, refused.json()["error"]["code"]) == (409, "no_spin_left")

    # A new day in Paris, a new free spin.
    fake_clock.set(NEXT_MORNING)
    assert (await wheel_status(cami, org.id))["free_spin"] is True
    assert (await spun(cami, org.id))["status"]["free_spin"] is False


async def test_laurels_coins_spins_and_the_wordle_double(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock, rigged: list[str]
) -> None:
    fake_clock.set(MORNING)
    org = await make_org()
    cami = await person(org, "reader", "Cami")
    before = await balance(cami)
    rigged.extend(["chest:volley", "laurel", "headline", "coins", "wordle_double"])

    volley = await spun(cami, org.id)
    assert (volley["slice"], volley["prize"], volley["reward"]["spins"]) == ("chest", "volley", 10)
    assert volley["status"]["spins"] == 10
    assert (await spun(cami, org.id))["reward"]["laurels"] == 1
    assert (await spun(cami, org.id))["reward"]["laurels"] == 10
    assert (await spun(cami, org.id))["reward"]["coins"] == 100
    double = await spun(cami, org.id)
    assert double["reward"]["wordle_double"] is True
    assert (double["status"]["wordle_doubles"], double["status"]["spins"]) == (1, 6)

    after = await member(cami)
    assert (after.balance, after.coins, after.season_score) == (before + 11, 100, 0)

    # The next Wordle won pays its tries' laurels twice, once.
    answer = await the_word(cami, org.id)
    await guess(cami, org.id, wrong_words(1, answer)[0])
    won = (await guess(cami, org.id, answer)).json()
    assert (won["state"], won["laurels"], won["doubled"]) == ("won", 8, True)
    assert await balance(cami) == before + 11 + 8 + 8
    assert (await member(cami)).wordle_doubles == 0
    async with transaction() as session:
        reasons = (
            await session.scalars(
                select(LedgerEntry.reason).where(
                    LedgerEntry.membership_id == cami.member.id, LedgerEntry.kind == "wheel"
                )
            )
        ).all()
    assert sorted(r.split(":")[0] for r in reasons if r) == [
        "wheel",
        "wheel",
        "wheel-wordle",
    ]


async def test_a_coupon_lowers_one_purchase_when_it_beats_the_deal(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock, rigged: list[str]
) -> None:
    fake_clock.set(MORNING)
    org = await make_org()
    cami = await person(org, "reader", "Cami")
    await give_coins(cami.member, 2000)
    rigged.extend(["color_coupon", "chest:frame_coupon"])

    color = await spun(cami, org.id)
    assert color["reward"]["coupon"]["kind"] == "color"
    assert color["reward"]["coupon"]["discount_pct"] == 50
    assert [c["kind"] for c in color["status"]["coupons"]] == ["color"]

    items = await catalog(cami, org.id)
    # The deal of the week (peach at 20 %) gives way to the coupon's 50 %, which has no end.
    peach = items["color-48"]
    assert (peach["price"], peach["regular_price"], peach["discount_pct"]) == (200, 400, 50)
    assert (peach["coupon"], peach["discount_until"]) == (True, None)
    frame = next(e for k, e in items.items() if e["item"]["kind"] == "frame" and k != "frame-gold")
    assert (frame["coupon"], frame["discount_pct"]) == (False, None)

    bought = await cami.client.post(
        f"/api/orgs/{org.id}/catalog/{peach['item']['id']}/purchase", json={"price": 200}
    )
    assert bought.status_code == 201, bought.text
    assert bought.json()["coins"] == 1800
    async with transaction() as session:
        used = await session.scalar(select(WheelCoupon).where(WheelCoupon.kind == "color"))
        assert used is not None and str(used.used_item_id) == peach["item"]["id"]
    # Used up: no other colour has it.
    left = await catalog(cami, org.id)
    assert not any(e["coupon"] for e in left.values() if e["item"]["kind"] == "color")

    # The chest's frame coupon: −30 % on every frame but the gold one.
    await spin(cami, org.id)  # no spin left: refused
    fake_clock.set(NEXT_MORNING)
    assert (await spun(cami, org.id))["reward"]["coupon"]["discount_pct"] == 30
    items = await catalog(cami, org.id)
    gold = items["frame-gold"]
    assert (gold["coupon"], gold["price"]) == (False, 10_000)
    frame = next(e for k, e in items.items() if e["item"]["kind"] == "frame" and k != "frame-gold")
    assert (frame["coupon"], frame["discount_pct"]) == (True, 30)
    assert frame["price"] == frame["regular_price"] * 70 // 100


async def test_a_coupon_for_a_kind_owned_whole_turns_into_coins(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock, rigged: list[str]
) -> None:
    fake_clock.set(MORNING)
    org = await make_org()
    cami = await person(org, "reader", "Cami")
    async with transaction() as session:
        animations = (
            await session.scalars(
                select(CatalogItem).where(
                    CatalogItem.kind == "animation", CatalogItem.price.is_not(None)
                )
            )
        ).all()
        for item in animations:
            session.add(OwnedItem(membership_id=cami.member.id, item_id=item.id, source="purchase"))
    rigged.append("chest:animation_coupon")
    reward = (await spun(cami, org.id))["reward"]
    assert (reward["coupon"], reward["coins"], reward["fallback"]) == (None, 100, True)
    assert (await member(cami)).coins == 100


async def test_the_scoop_numbers_a_plaque_passes_the_flash_on_gives_coins_and_a_round(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock, rigged: list[str]
) -> None:
    fake_clock.set(MORNING)
    org = await make_org()
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    rigged.append("chest:scoop")
    scoop = await spun(cami, org.id)
    assert (scoop["slice"], scoop["prize"]) == ("chest", "scoop")
    plaque = scoop["reward"]["scoop"]
    assert (plaque["number"], plaque["day"]) == (1, "2026-11-16")
    assert scoop["reward"]["round_spins"] == 1
    assert scoop["reward"]["coins"] == 2000
    assert (await member(cami)).coins == 2000
    # The round on the house: one spin for everyone, the winner too.
    assert scoop["status"]["spins"] == 1
    assert (await wheel_status(leo, org.id))["spins"] == 1
    assert scoop["status"]["plaques"] == [plaque]

    card = (await leo.client.get(f"/api/orgs/{org.id}/members/{cami.member.id}")).json()
    assert card["plaques"] == [plaque]
    flash = [o for o in card["collection"] if o["item"]["key"] == "animation-paparazzi"]
    assert [o["source"] for o in flash] == ["wheel"]
    # Never sold: only its owner sees it in the catalog.
    assert "animation-paparazzi" in await catalog(cami, org.id)
    assert "animation-paparazzi" not in await catalog(leo, org.id)
    worn = await cami.client.patch(
        f"/api/orgs/{org.id}/members/me",
        json={"avatar_animation_item_id": flash[0]["item"]["id"]},
    )
    assert worn.status_code == 200, worn.text

    assert scoop["status"]["flash_holder"] == {"member_id": str(cami.member.id), "pseudo": "Cami"}

    # Léo's Scoop is the newsroom's second: the flash is his now, off Cami's avatar, and out of
    # her catalog; she keeps her plaque.
    rigged.extend(["chest:scoop", "chest:scoop"])
    second = await spun(leo, org.id)
    assert second["reward"]["scoop"]["number"] == 2
    assert second["status"]["flash_holder"]["pseudo"] == "Léo"
    assert (await member(cami)).avatar_animation_item_id is None
    assert "animation-paparazzi" not in await catalog(cami, org.id)
    assert "animation-paparazzi" in await catalog(leo, org.id)
    assert [p["number"] for p in (await wheel_status(cami, org.id))["plaques"]] == [1]

    # Cami's next one takes it back, and adds a plaque.
    again = await spun(cami, org.id)
    assert again["reward"]["scoop"]["number"] == 3
    assert [p["number"] for p in again["status"]["plaques"]] == [1, 3]
    assert again["status"]["flash_holder"]["pseudo"] == "Cami"
    assert "animation-paparazzi" not in await catalog(leo, org.id)
    # How many times the newsroom drew each prize, and the member did.
    chest = {sector["slice"]: sector for sector in again["status"]["sectors"]}["chest"]
    assert (chest["drawn"], chest["drawn_mine"]) == (3, 2)
    prizes = {entry["prize"]: entry for entry in again["status"]["chest"]}
    assert (prizes["scoop"]["drawn"], prizes["scoop"]["drawn_mine"]) == (3, 2)
    assert (prizes["volley"]["drawn"], prizes["volley"]["drawn_mine"]) == (0, 0)
    async with transaction() as session:
        owned = (
            await session.scalars(
                select(OwnedItem.id).where(
                    OwnedItem.membership_id == cami.member.id, OwnedItem.source == "wheel"
                )
            )
        ).all()
    assert len(owned) == 1


async def test_a_gold_plaque_can_be_put_forward_on_its_owners_card(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock, rigged: list[str]
) -> None:
    fake_clock.set(MORNING)
    org = await make_org()
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    rigged.append("chest:scoop")
    plaque = (await spun(cami, org.id))["reward"]["scoop"]

    mine = await cami.client.patch(
        f"/api/orgs/{org.id}/members/me",
        json={"showcase": [{"kind": "plaque", "id": plaque["id"]}]},
    )
    assert mine.status_code == 200, mine.text
    card = (await leo.client.get(f"/api/orgs/{org.id}/members/{cami.member.id}")).json()
    assert card["showcase"] == [{"kind": "plaque", "item": None, "trophy": None, "plaque": plaque}]

    # Only its owner's.
    theirs = await leo.client.patch(
        f"/api/orgs/{org.id}/members/me",
        json={"showcase": [{"kind": "plaque", "id": plaque["id"]}]},
    )
    assert theirs.status_code == 422
    assert theirs.json()["error"]["fields"] == {"showcase": "not_owned"}


async def test_in_development_a_switch_gives_every_spin_the_same_outcome(
    make_org: MakeOrg,
    person: MakePerson,
    fake_clock: clock.FakeClock,
    rigged: list[str],
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    fake_clock.set(MORNING)
    org = await make_org()
    cami = await person(org, "reader", "Cami")
    # Anywhere but in development, there is no switch.
    assert (await cami.client.get(url(org.id, "/force"))).status_code == 404
    refused = await cami.client.put(url(org.id, "/force"), json={"outcome": "chest:scoop"})
    assert refused.status_code == 404

    settings = wheel.get_settings().model_copy(
        update={"environment": "development", "wheel_force_file": tmp_path / "wheel-force"}
    )
    monkeypatch.setattr(wheel, "get_settings", lambda: settings)
    assert (await cami.client.get(url(org.id, "/force"))).json() == {"outcome": None}
    chosen = await cami.client.put(url(org.id, "/force"), json={"outcome": "respin"})
    assert chosen.json() == {"outcome": "respin"}
    # Every spin, until chance again: each « Deuxième édition » gives the spin the next one uses.
    for _ in range(3):
        assert (await spun(cami, org.id))["slice"] == "respin"
    assert (await cami.client.get(url(org.id, "/force"))).json() == {"outcome": "respin"}

    chance = await cami.client.put(url(org.id, "/force"), json={"outcome": None})
    assert chance.json() == {"outcome": None}
    rigged.append("laurel")
    assert (await spun(cami, org.id))["slice"] == "laurel"

    # The chest's outcomes say their prize.
    unknown = await cami.client.put(url(org.id, "/force"), json={"outcome": "chest"})
    assert unknown.status_code == 422
