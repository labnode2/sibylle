import asyncio
import importlib.util
import uuid
from datetime import datetime, timedelta
from types import ModuleType
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import and_, func, select, text, update
from tests.conftest import ClientFor, MakeMember, MakeOrg, MakePerson, Person
from tests.contract.helpers import waiting_on_a_lock
from tests.contract.test_pronos import place, publish
from tests.contract.test_results import option, url

from sibylle import clock
from sibylle.db.migrate import MIGRATIONS
from sibylle.db.models import (
    CoinEntry,
    LedgerEntry,
    Membership,
    Season,
    SeasonClosure,
    Trophy,
)
from sibylle.db.session import transaction
from sibylle.domain.coins import CoinKind
from sibylle.domain.ledger import adjustment
from sibylle.services import coins, ledger
from sibylle.services.ledger import check_caches
from sibylle.worker.jobs import advance_pronos, close_finished_seasons, grant_weekly_coins

pytestmark = pytest.mark.integration

PARIS = ZoneInfo("Europe/Paris")
WINTER_2026 = datetime(2026, 12, 21, 0, 0, 30, tzinfo=PARIS)
SPRING_2027 = datetime(2027, 3, 21, 0, 0, 30, tzinfo=PARIS)


async def resolve(
    journalist: Person, org_id: uuid.UUID, prono: dict[str, object], answer: str
) -> None:
    response = await journalist.client.post(
        url(org_id, str(prono["id"]), "resolve"),
        json={"correct_option_ids": [option(prono, answer)]},  # type: ignore[arg-type]
    )
    assert response.status_code == 200, response.text


async def trophies(season: tuple[int, str]) -> dict[str, tuple[int, int, bool]]:
    """Pseudo → (gold laurels engraved, rank, podium) for one season."""
    year, name = season
    async with transaction() as session:
        rows = await session.execute(
            select(Membership.pseudo, Trophy.score, Trophy.rank, Trophy.podium)
            .join(Membership, Membership.id == Trophy.membership_id)
            .join(Season, Season.id == Trophy.season_id)
            .where(Season.year == year, Season.name == name)
        )
        return {pseudo: (score, rank, podium) for pseudo, score, rank, podium in rows}


async def counters(org_id: uuid.UUID) -> dict[str, tuple[int, int]]:
    """Pseudo → (balance, season score)."""
    async with transaction() as session:
        rows = await session.execute(
            select(Membership.pseudo, Membership.balance, Membership.season_score).where(
                Membership.org_id == org_id
            )
        )
        return {pseudo: (balance, score) for pseudo, balance, score in rows}


async def count(
    model: type[LedgerEntry] | type[Trophy] | type[SeasonClosure] | type[CoinEntry],
) -> int:
    async with transaction() as session:
        return int(await session.scalar(select(func.count()).select_from(model)) or 0)


async def test_the_end_of_the_season(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org(early_bird_pct=0)
    hugo = await person(org, "journalist", "Hugo")
    cami, leo, manon, paul = [
        await person(org, "reader", n) for n in ("Cami", "Léo", "Manon", "Paul")
    ]
    await person(org, "reader", "Zoé")  # never bets: no trophy

    prono = await publish(hugo.client, str(org.id))
    org_id = str(org.id)
    await place(cami.client, org_id, prono["id"], option_id=option(prono, "Nice"), stake=10)
    await place(leo.client, org_id, prono["id"], option_id=option(prono, "Monaco"), stake=1)
    await place(manon.client, org_id, prono["id"], option_id=option(prono, "Monaco"), stake=10)
    await place(paul.client, org_id, prono["id"], option_id=option(prono, "Monaco"), stake=20)
    fake_clock.advance(timedelta(days=4))
    await advance_pronos()
    await resolve(hugo, org.id, prono, "Nice")
    # Paul leaves before the end of the season: his trophy and his reset still come.
    async with transaction() as session:
        await session.execute(
            update(Membership).where(Membership.id == paul.member.id).values(status="left")
        )

    assert await counters(org.id) == {
        "Hugo": (100, 0),
        "Cami": (151, 51),  # 100 − 10 + 20 base + the pot of 41
        "Léo": (99, -1),
        "Manon": (90, -10),
        "Paul": (80, -20),
        "Zoé": (100, 0),
    }

    # Nothing to close before the end of autumn.
    fake_clock.set(datetime(2026, 12, 20, 23, 59, tzinfo=PARIS))
    assert await close_finished_seasons() == 0

    fake_clock.set(WINTER_2026)
    assert await close_finished_seasons() == 1
    # The gold laurels, the starting balance included.
    assert await trophies((2026, "autumn")) == {
        "Cami": (151, 1, True),
        "Léo": (99, 2, True),
        "Manon": (90, 3, True),
        "Paul": (80, 4, False),
    }
    assert await counters(org.id) == {
        name: (100, 0) for name in ("Hugo", "Cami", "Léo", "Manon", "Paul", "Zoé")
    }
    async with transaction() as session:
        assert await check_caches(session, org.id) == []
        resets = (
            await session.scalars(
                select(LedgerEntry.amount)
                .where(LedgerEntry.kind == "season_reset")
                .order_by(LedgerEntry.amount)
            )
        ).all()
    assert list(resets) == [-51, 1, 10, 20]  # Cami, Léo, Manon, Paul; Hugo and Zoé had 100
    # The gold laurels became as many coins, for those who did not play too.
    assert {name: coins for name, (_, _, coins) in (await wallet(org.id)).items()} == {
        "Hugo": 100,
        "Cami": 151,
        "Léo": 99,
        "Manon": 90,
        "Paul": 80,
        "Zoé": 100,
    }
    await caches_match(org.id)

    # The newsroom was created in November: earlier seasons are not closed for it.
    async with transaction() as session:
        closed = (
            await session.execute(
                select(Season.year, Season.name)
                .join(SeasonClosure, SeasonClosure.season_id == Season.id)
                .where(SeasonClosure.org_id == org.id)
            )
        ).all()
    assert [tuple(row) for row in closed] == [(2026, "autumn")]

    # A second run, or two at once after a restart, pays nothing twice.
    entries, closures, coin_entries = (
        await count(LedgerEntry),
        await count(SeasonClosure),
        await count(CoinEntry),
    )
    assert await asyncio.gather(close_finished_seasons(), close_finished_seasons()) == [0, 0]
    assert (await count(LedgerEntry), await count(SeasonClosure), await count(CoinEntry)) == (
        entries,
        closures,
        coin_entries,
    )
    assert await count(Trophy) == 4


async def test_two_runs_at_once_close_the_season_once(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    org = await make_org()
    hugo = await person(org, "journalist")
    cami = await person(org, "reader", "Cami")
    prono = await publish(hugo.client, str(org.id))
    await place(cami.client, str(org.id), prono["id"], option_id=option(prono, "Nice"), stake=10)
    fake_clock.advance(timedelta(days=4))
    await advance_pronos()
    await resolve(hugo, org.id, prono, "Nice")

    fake_clock.set(WINTER_2026)
    assert sorted(await asyncio.gather(close_finished_seasons(), close_finished_seasons())) == [
        0,
        1,
    ]
    assert await count(Trophy) == 1
    assert await count(SeasonClosure) == 1
    assert set((await counters(org.id)).values()) == {(100, 0)}


async def wallet(org_id: uuid.UUID) -> dict[str, tuple[int, int, int]]:
    """Pseudo → (balance, season score, coins)."""
    async with transaction() as session:
        rows = await session.execute(
            select(
                Membership.pseudo, Membership.balance, Membership.season_score, Membership.coins
            ).where(Membership.org_id == org_id)
        )
        return {pseudo: (balance, score, coins) for pseudo, balance, score, coins in rows}


async def caches_match(org_id: uuid.UUID) -> None:
    async with transaction() as session:
        assert await check_caches(session, org_id) == []
        rows = await session.execute(
            select(
                Membership.pseudo, Membership.coins, func.coalesce(func.sum(CoinEntry.amount), 0)
            )
            .outerjoin(CoinEntry, CoinEntry.membership_id == Membership.id)
            .where(Membership.org_id == org_id)
            .group_by(Membership.id)
        )
        assert all(coins == total for _, coins, total in rows)


async def test_the_season_closes_without_waiting_for_its_results(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    """A bet still waiting at the end of the season does not hold the closure back: its stake
    is engraved with the gold laurels, everyone starts winter from the starting balance, and its
    result, when it comes, pays in coins. What is played in winter meanwhile stays."""
    fake_clock.set(datetime(2026, 12, 19, 12, tzinfo=PARIS))
    org = await make_org(early_bird_pct=0)
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    autumn = await publish(
        hugo.client,
        str(org.id),
        closes_at=datetime(2026, 12, 23, 12, tzinfo=PARIS).isoformat(),
    )
    await place(cami.client, str(org.id), autumn["id"], option_id=option(autumn, "Nice"), stake=10)
    await place(leo.client, str(org.id), autumn["id"], option_id=option(autumn, "Monaco"), stake=10)

    fake_clock.set(WINTER_2026)
    assert await close_finished_seasons() == 1
    # The stakes in play count as if given back.
    assert await trophies((2026, "autumn")) == {"Cami": (100, 1, True), "Léo": (100, 1, True)}
    # Those gold laurels became as many coins.
    assert await wallet(org.id) == {name: (100, 0, 100) for name in ("Hugo", "Cami", "Léo")}
    me = (await cami.client.get(f"/api/orgs/{org.id}")).json()["my_membership"]
    assert (me["balance"], me["gold"]) == (100, 100)
    pending = (await cami.client.get(url(org.id, autumn["id"]))).json()["my_bet"]
    assert (pending["outcome"], pending["in_coins"]) == ("pending", True)

    # Meanwhile, in winter, Cami stakes 5 on a new prono and receives 7 laurels.
    winter = await publish(
        hugo.client,
        str(org.id),
        closes_at=datetime(2027, 1, 10, 12, tzinfo=PARIS).isoformat(),
    )
    await place(cami.client, str(org.id), winter["id"], option_id=option(winter, "Nul"), stake=5)
    async with transaction() as session:
        await ledger.append(session, cami.member.id, adjustment(7), reason="Cadeau")

    fake_clock.set(datetime(2026, 12, 24, 12, tzinfo=PARIS))
    await advance_pronos()
    await resolve(hugo, org.id, autumn, "Nice")
    # Cami's gain, 20 of base and the pot of 20, comes in coins: her laurels and score stay.
    assert await wallet(org.id) == {
        "Hugo": (100, 0, 100),
        "Cami": (100 - 5 + 7, 0, 100 + 40),
        "Léo": (100, 0, 100),
    }
    detail = (await cami.client.get(url(org.id, autumn["id"]))).json()
    assert (detail["my_bet"]["outcome"], detail["my_bet"]["payout"]) == ("won", 40)
    assert detail["my_bet"]["in_coins"] is True
    edition = detail["special_edition"]
    assert edition["pot_lost"] is False
    [winner] = edition["winners"]
    assert (winner["base_gain"], winner["pot_share"], winner["in_coins"]) == (20, 20, True)
    # The trophy stays as engraved; winter's bet still pays in laurels.
    assert await trophies((2026, "autumn")) == {"Cami": (100, 1, True), "Léo": (100, 1, True)}
    mine = (await cami.client.get(url(org.id, winter["id"]))).json()["my_bet"]
    assert mine["in_coins"] is False
    await caches_match(org.id)


async def test_the_list_tells_a_prono_of_a_past_season(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    """In the list, a prono published in a season that is over says so, and its pot is in coins
    for a member whose bet pays in coins: one placed then, not one placed since."""
    fake_clock.set(datetime(2026, 12, 19, 12, tzinfo=PARIS))
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    autumn = await publish(
        hugo.client,
        str(org.id),
        closes_at=datetime(2026, 12, 23, 12, tzinfo=PARIS).isoformat(),
    )
    await place(cami.client, str(org.id), autumn["id"], option_id=option(autumn, "Nice"), stake=10)

    fake_clock.set(WINTER_2026)
    assert await close_finished_seasons() == 1
    await place(leo.client, str(org.id), autumn["id"], option_id=option(autumn, "Nul"), stake=10)
    winter = await publish(
        hugo.client,
        str(org.id),
        closes_at=datetime(2027, 1, 10, 12, tzinfo=PARIS).isoformat(),
    )

    async def listed(member: Person) -> dict[str, tuple[bool, bool]]:
        page = await member.client.get(f"/api/orgs/{org.id}/pronos", params={"state": "open"})
        return {p["id"]: (p["past_season"], p["pot_in_coins"]) for p in page.json()["items"]}

    assert await listed(cami) == {autumn["id"]: (True, True), winter["id"]: (False, False)}
    assert await listed(leo) == {autumn["id"]: (True, False), winter["id"]: (False, False)}
    assert await listed(hugo) == {autumn["id"]: (True, False), winter["id"]: (False, False)}


async def test_the_list_shows_the_pot_in_coins_to_a_member_who_did_not_play(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    """Without a bet of theirs, a member sees in coins the pot of a prono that takes no more bets
    and whose bets all pay in coins; in laurels when some pay in laurels."""
    fake_clock.set(datetime(2026, 12, 19, 12, tzinfo=PARIS))
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    before = await publish(
        hugo.client,
        str(org.id),
        closes_at=datetime(2026, 12, 20, 12, tzinfo=PARIS).isoformat(),
    )
    across = await publish(
        hugo.client,
        str(org.id),
        closes_at=datetime(2026, 12, 22, 12, tzinfo=PARIS).isoformat(),
    )
    for prono in (before, across):
        await place(
            cami.client, str(org.id), prono["id"], option_id=option(prono, "Nice"), stake=10
        )

    fake_clock.set(WINTER_2026)
    assert await close_finished_seasons() == 1
    await place(leo.client, str(org.id), across["id"], option_id=option(across, "Nul"), stake=10)
    fake_clock.set(datetime(2026, 12, 23, 12, tzinfo=PARIS))
    await advance_pronos()

    async def listed(member: Person) -> dict[str, bool]:
        page = await member.client.get(f"/api/orgs/{org.id}/pronos", params={"state": "closed"})
        return {p["id"]: p["pot_in_coins"] for p in page.json()["items"]}

    assert await listed(hugo) == {before["id"]: True, across["id"]: False}
    assert await listed(leo) == {before["id"]: True, across["id"]: False}
    assert await listed(cami) == {before["id"]: True, across["id"]: True}


async def test_an_open_ended_prono_pays_in_coins_after_its_season(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    """Its stake, still in play, is engraved with the gold laurels and no longer counts after
    the closure; the result, when it comes, pays in coins."""
    org = await make_org(early_bird_pct=0)
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    prono = await publish(
        hugo.client, str(org.id), kind="date", options=[], open_ended=True, closes_at=None
    )
    day = (clock.now() + timedelta(days=60)).date().isoformat()
    await place(cami.client, str(org.id), prono["id"], date_value=day, stake=10)

    fake_clock.set(WINTER_2026)
    assert await close_finished_seasons() == 1
    assert await trophies((2026, "autumn")) == {"Cami": (100, 1, True)}
    assert (await wallet(org.id))["Cami"] == (100, 0, 100)
    async with transaction() as session:
        assert await coins.in_play(session, [cami.member.id]) == {}

    resolved = await hugo.client.post(
        url(org.id, prono["id"], "resolve"), json={"result_date": day}
    )
    assert resolved.status_code == 200, resolved.text
    assert (await wallet(org.id))["Cami"] == (100, 0, 100 + 20 + 10)
    await caches_match(org.id)


async def test_a_correction_after_the_closure_moves_coins_only(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    """A result designated in autumn and corrected in winter: the autumn laurels stay as the
    trophy engraved them; the correction takes back in coins, never below zero, and pays the new
    winners in coins. A second correction takes back those coins."""
    fake_clock.set(datetime(2026, 12, 19, 12, tzinfo=PARIS))
    org = await make_org(early_bird_pct=0)
    hugo = await person(org, "editor", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    prono = await publish(
        hugo.client,
        str(org.id),
        closes_at=datetime(2026, 12, 19, 18, tzinfo=PARIS).isoformat(),
    )
    await place(cami.client, str(org.id), prono["id"], option_id=option(prono, "Nice"), stake=10)
    await place(leo.client, str(org.id), prono["id"], option_id=option(prono, "Monaco"), stake=10)
    fake_clock.set(datetime(2026, 12, 20, 12, tzinfo=PARIS))
    await advance_pronos()
    await resolve(hugo, org.id, prono, "Nice")

    fake_clock.set(WINTER_2026)
    assert await close_finished_seasons() == 1
    assert await trophies((2026, "autumn")) == {"Cami": (130, 1, True), "Léo": (90, 2, True)}
    # The gold laurels became as many coins; Cami spends 100 of hers.
    assert await wallet(org.id) == {
        "Hugo": (100, 0, 100),
        "Cami": (100, 0, 130),
        "Léo": (100, 0, 90),
    }
    async with transaction() as session:
        await coins.append(session, cami.member.id, CoinKind.PURCHASE, -100, item_key="color-1")

    monaco = {"correct_option_ids": [option(prono, "Monaco")]}
    corrected = await hugo.client.post(url(org.id, prono["id"], "correct"), json=monaco)
    assert corrected.status_code == 200, corrected.text
    # Cami gives back the 30 coins she has left of her 40; Léo's 40 come in coins.
    assert await wallet(org.id) == {
        "Hugo": (100, 0, 100),
        "Cami": (100, 0, 0),
        "Léo": (100, 0, 90 + 40),
    }
    nice = {"correct_option_ids": [option(prono, "Nice")]}
    corrected = await hugo.client.post(url(org.id, prono["id"], "correct"), json=nice)
    assert corrected.status_code == 200, corrected.text
    assert await wallet(org.id) == {
        "Hugo": (100, 0, 100),
        "Cami": (100, 0, 40),
        "Léo": (100, 0, 90),
    }
    assert await trophies((2026, "autumn")) == {"Cami": (130, 1, True), "Léo": (90, 2, True)}
    await caches_match(org.id)


async def test_a_cancellation_after_the_closure_gives_the_stakes_back_in_coins(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    fake_clock.set(datetime(2026, 12, 19, 12, tzinfo=PARIS))
    org = await make_org()
    ines = await person(org, "editor", "Inès")
    cami = await person(org, "reader", "Cami")
    prono = await publish(ines.client, str(org.id))
    await place(cami.client, str(org.id), prono["id"], option_id=option(prono, "Nice"), stake=10)

    fake_clock.set(WINTER_2026)
    assert await close_finished_seasons() == 1
    cancelled = await ines.client.post(
        url(org.id, prono["id"], "cancel"), json={"reason": "Match reporté"}
    )
    assert cancelled.status_code == 200, cancelled.text
    # Her 100 gold laurels at the end of autumn, then her stake given back.
    assert (await wallet(org.id))["Cami"] == (100, 0, 100 + 10)
    mine = (await cami.client.get(url(org.id, prono["id"]))).json()["my_bet"]
    assert (mine["outcome"], mine["in_coins"]) == ("refunded", True)
    await caches_match(org.id)


async def test_seasons_over_close_one_after_the_other(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    """A worker back in spring closes autumn, then winter, even with a result still waiting."""
    org = await make_org()
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    prono = await publish(hugo.client, str(org.id))
    await place(cami.client, str(org.id), prono["id"], option_id=option(prono, "Nice"), stake=10)

    fake_clock.set(SPRING_2027)
    assert await close_finished_seasons() == 2
    async with transaction() as session:
        closed = (
            await session.execute(
                select(Season.year, Season.name)
                .join(SeasonClosure, SeasonClosure.season_id == Season.id)
                .where(SeasonClosure.org_id == org.id)
                .order_by(Season.starts_at)
            )
        ).all()
    assert [tuple(row) for row in closed] == [(2026, "autumn"), (2026, "winter")]
    assert await trophies((2026, "autumn")) == {"Cami": (100, 1, True)}
    assert set((await counters(org.id)).values()) == {(100, 0)}
    # Each season's end converted its gold laurels: 100 in autumn, 100 again in winter.
    assert {name: coins for name, (_, _, coins) in (await wallet(org.id)).items()} == {
        "Hugo": 200,
        "Cami": 200,
    }
    await caches_match(org.id)


async def test_a_settlement_at_the_moment_of_closing_does_not_deadlock(
    make_org: MakeOrg, make_member: MakeMember, fake_clock: clock.FakeClock
) -> None:
    """A settlement locks its members in id order. The closure, which locks the whole newsroom,
    takes the same order, so it waits for the settlement instead of deadlocking with it."""
    org = await make_org()
    first, second, third = sorted([(await make_member(org)).id for _ in range(3)])
    # Names in the opposite order to the ids: the order the closure used to lock in.
    async with transaction() as session:
        for member_id, pseudo in ((first, "Zoé"), (second, "Manon"), (third, "Cami")):
            await session.execute(
                update(Membership).where(Membership.id == member_id).values(pseudo=pseudo)
            )

    fake_clock.set(WINTER_2026)
    async with transaction() as settling:
        await settling.execute(
            select(Membership.id).where(Membership.id == first).with_for_update()
        )
        closing = asyncio.create_task(close_finished_seasons(org.id))
        await waiting_on_a_lock(closing)
        await settling.execute(
            select(Membership.id)
            .where(Membership.id.in_([second, third]))
            .order_by(Membership.id)
            .with_for_update()
        )
    assert await closing == 1


async def test_the_end_of_the_season_is_told_once(
    make_org: MakeOrg, person: MakePerson, client_for: ClientFor, fake_clock: clock.FakeClock
) -> None:
    """The pop-up of the season's end: the trophy and its rank for those who played, the gold
    laurels and the coins they became for everyone, until the member says it was seen."""
    fake_clock.set(datetime(2026, 12, 19, 12, tzinfo=PARIS))
    org = await make_org(early_bird_pct=0)
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    prono = await publish(
        hugo.client,
        str(org.id),
        closes_at=datetime(2026, 12, 19, 18, tzinfo=PARIS).isoformat(),
    )
    await place(cami.client, str(org.id), prono["id"], option_id=option(prono, "Nice"), stake=10)
    await place(leo.client, str(org.id), prono["id"], option_id=option(prono, "Monaco"), stake=10)
    fake_clock.set(datetime(2026, 12, 20, 12, tzinfo=PARIS))
    await advance_pronos()
    await resolve(hugo, org.id, prono, "Nice")
    news = f"/api/orgs/{org.id}/coins/season"
    assert (await cami.client.get(news)).json() is None

    fake_clock.set(WINTER_2026)
    assert await close_finished_seasons() == 1
    autumn = {"year": 2026, "name": "autumn"}
    assert (await cami.client.get(news)).json() == {
        "season": autumn,
        "gold": 130,
        "amount": 130,
        "trophy": {"rank": 1, "podium": True, "players": 2},
    }
    assert (await leo.client.get(news)).json() == {
        "season": autumn,
        "gold": 90,
        "amount": 90,
        "trophy": {"rank": 2, "podium": True, "players": 2},
    }
    # Hugo did not play: no trophy, his laurels became coins all the same.
    assert (await hugo.client.get(news)).json() == {
        "season": autumn,
        "gold": 100,
        "amount": 100,
        "trophy": None,
    }

    # The data export says which season's end converted the laurels.
    [newsroom] = (await cami.client.get("/api/me/export")).json()["newsrooms"]
    assert [(e["kind"], e["amount"], e["season"]) for e in newsroom["coins"]] == [
        ("season", 130, autumn)
    ]

    # A season not over, or unknown, cannot be marked as seen.
    for season in ({"year": 2026, "name": "winter"}, {"year": 1990, "name": "spring"}):
        refused = await cami.client.post(f"{news}/seen", json=season)
        assert refused.status_code == 422, refused.text
    seen = await cami.client.post(f"{news}/seen", json=autumn)
    assert seen.status_code == 204, seen.text
    assert (await cami.client.get(news)).json() is None
    # Seen by Cami only.
    assert (await leo.client.get(news)).json()["season"] == autumn

    # The next season's end is news again; marking an older one as seen changes nothing.
    fake_clock.set(SPRING_2027)
    assert await close_finished_seasons() == 1
    # Their sessions ran out over the winter: they sign in again.
    cami.client, leo.client = await client_for(cami.account), await client_for(leo.account)
    winter = {"year": 2026, "name": "winter"}
    assert (await cami.client.get(news)).json() == {
        "season": winter,
        "gold": 100,
        "amount": 100,
        "trophy": None,
    }
    assert (await cami.client.post(f"{news}/seen", json=autumn)).status_code == 204
    assert (await cami.client.get(news)).json()["season"] == winter
    # Léo, who never closed the autumn's pop-up, is told of the latest end only.
    assert (await leo.client.get(news)).json()["season"] == winter
    assert (await leo.client.post(f"{news}/seen", json=winter)).status_code == 204
    assert (await leo.client.get(news)).json() is None


def _load_revision(name: str) -> ModuleType:
    """A migration's module: their names start with a digit, out of reach of `import`."""
    path = MIGRATIONS / "versions" / name
    spec = importlib.util.spec_from_file_location(path.stem, path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


async def test_the_migration_converts_the_seasons_closed_before_it(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    """Revision 0051 converts the seasons that the code before it closed, which engraved the
    trophies and reset the balances without coins: it writes what a closure writes now, the
    stakes still in play included, and nothing for a member who left their data behind."""
    fake_clock.set(datetime(2026, 12, 19, 12, tzinfo=PARIS))
    org = await make_org(early_bird_pct=0)
    hugo = await person(org, "journalist", "Hugo")
    cami, leo, manon, paul = [
        await person(org, "reader", n) for n in ("Cami", "Léo", "Manon", "Paul")
    ]
    settled = await publish(
        hugo.client,
        str(org.id),
        closes_at=datetime(2026, 12, 19, 18, tzinfo=PARIS).isoformat(),
    )
    waiting = await publish(
        hugo.client,
        str(org.id),
        closes_at=datetime(2026, 12, 23, 12, tzinfo=PARIS).isoformat(),
    )
    await place(
        cami.client, str(org.id), settled["id"], option_id=option(settled, "Nice"), stake=10
    )
    await place(
        leo.client, str(org.id), settled["id"], option_id=option(settled, "Monaco"), stake=10
    )
    await place(
        manon.client, str(org.id), waiting["id"], option_id=option(waiting, "Nul"), stake=25
    )
    await place(paul.client, str(org.id), waiting["id"], option_id=option(waiting, "Nice"), stake=5)
    fake_clock.set(datetime(2026, 12, 20, 12, tzinfo=PARIS))
    await advance_pronos()
    await resolve(hugo, org.id, settled, "Nice")
    # Léo leaves, Paul's data is erased: one keeps his balance, the other has nobody to give it to.
    async with transaction() as session:
        await session.execute(
            update(Membership).where(Membership.id == leo.member.id).values(status="left")
        )
        await session.execute(
            update(Membership).where(Membership.id == paul.member.id).values(status="anonymized")
        )

    fake_clock.set(WINTER_2026)
    assert await close_finished_seasons() == 1

    async def converted() -> dict[str, tuple[int, int | None, int | None]]:
        """Pseudo → (coins, gold laurels converted, the season's coins)."""
        async with transaction() as session:
            rows = await session.execute(
                select(Membership.pseudo, Membership.coins, CoinEntry.gold, CoinEntry.amount)
                .outerjoin(
                    CoinEntry,
                    and_(
                        CoinEntry.membership_id == Membership.id,
                        CoinEntry.kind == CoinKind.SEASON.value,
                    ),
                )
                .where(Membership.org_id == org.id)
            )
            return {pseudo: (coins, gold, amount) for pseudo, coins, gold, amount in rows}

    closure = await converted()
    assert closure == {
        "Hugo": (100, 100, 100),
        "Cami": (130, 130, 130),
        "Léo": (90, 90, 90),
        "Manon": (100, 100, 100),  # her stake still in play, as engraved on her trophy
        "Paul": (0, None, None),
    }

    # The code before 0051: the same closure, without its coins (the only ones here; the table
    # takes no DELETE). Winter goes on meanwhile.
    async with transaction() as session:
        await session.execute(text("TRUNCATE coin_entries"))
        await session.execute(update(Membership).values(coins=0))
    winter = await publish(
        hugo.client,
        str(org.id),
        closes_at=datetime(2027, 1, 10, 12, tzinfo=PARIS).isoformat(),
    )
    await place(cami.client, str(org.id), winter["id"], option_id=option(winter, "Nul"), stake=5)
    async with transaction() as session:
        await ledger.append(session, hugo.member.id, adjustment(7), reason="Cadeau")

    revision = _load_revision("0051_season_end_coins.py")
    async with transaction() as session:
        await session.execute(text(revision.CONVERT_CLOSED))
        await session.execute(text(revision.ADD_COINS))
    assert await converted() == closure
    await caches_match(org.id)


async def _seasons_identity() -> int:
    async with transaction() as session:
        return int(await session.scalar(text("SELECT last_value FROM seasons_id_seq")) or 0)


async def test_the_closure_takes_no_number_from_the_seasons_identity(
    db: None, fake_clock: clock.FakeClock
) -> None:
    """Run every minute, the closure job no longer uses up the seasons' identity, a SMALLINT: each
    try took a number, even with the season there, until 32767, and no season closed."""
    before = await _seasons_identity()
    for _ in range(5):
        assert await close_finished_seasons() == 0
    assert await _seasons_identity() == before


async def test_revision_0052_gives_the_seasons_identity_its_numbers_back(db: None) -> None:
    """In production the identity had reached 32767: the revision starts it again after the
    largest id, so that a season still to come can be added."""
    revision = _load_revision("0052_seasons_identity.py")
    async with transaction() as session:
        await session.execute(text("SELECT setval('seasons_id_seq', 32767)"))
        await session.execute(text(revision.RESTART))
        largest = await session.scalar(select(func.max(Season.id)))
        assert largest is not None
        assert await session.scalar(text("SELECT nextval('seasons_id_seq')")) == largest + 1
        await session.execute(text(revision.RESTART))


async def test_monday_waits_for_the_closure(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    """21 December 2026 is a Monday: the week's conversion waits for the autumn's closure, which
    turns the autumn's gold laurels into coins, then converts the winter's starting balance,
    instead of converting the autumn's laurels a second time."""
    fake_clock.set(datetime(2026, 12, 19, 12, tzinfo=PARIS))
    org = await make_org(early_bird_pct=0)
    hugo = await person(org, "journalist", "Hugo")
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    prono = await publish(
        hugo.client,
        str(org.id),
        closes_at=datetime(2026, 12, 19, 18, tzinfo=PARIS).isoformat(),
    )
    await place(cami.client, str(org.id), prono["id"], option_id=option(prono, "Nice"), stake=10)
    await place(leo.client, str(org.id), prono["id"], option_id=option(prono, "Monaco"), stake=10)
    fake_clock.set(datetime(2026, 12, 20, 12, tzinfo=PARIS))
    await advance_pronos()
    await resolve(hugo, org.id, prono, "Nice")

    fake_clock.set(WINTER_2026)
    # The conversion's turn comes first: it waits for the closure.
    assert await grant_weekly_coins() == 0
    assert await close_finished_seasons() == 1
    assert await grant_weekly_coins() == 3
    assert await wallet(org.id) == {
        "Hugo": (100, 0, 100 + 100),
        "Cami": (100, 0, 130 + 100),
        "Léo": (100, 0, 90 + 100),
    }
    await caches_match(org.id)
