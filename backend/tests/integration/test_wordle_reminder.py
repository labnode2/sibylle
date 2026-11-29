"""« Wordle pas encore fait » (contracts/notifications.md): at 18:00 (Paris), for the members who
switched it on and whose game of the day is not over, once a day in each newsroom; by push and
e-mail only, never in the app's bubbles."""

from datetime import datetime, timedelta
from typing import Any

import pytest
from sqlalchemy import update
from tests.conftest import MakeMember, MakeOrg, MakePerson, Person
from tests.contract.helpers import notifications
from tests.contract.test_wordle import drawn, finish, guess, played, wrong_words
from tests.integration.test_notifications import emailed, send, states, subscribe

from sibylle import clock
from sibylle.db.models import Membership, Organisation
from sibylle.db.session import transaction
from sibylle.domain.seasons import PARIS
from sibylle.notify.push import MemoryPushSender
from sibylle.realtime import bus
from sibylle.services import minigames
from sibylle.worker.jobs import wordle_reminders

pytestmark = pytest.mark.integration

TYPE = "wordle_reminder"
SIX_PM = datetime(2026, 11, 16, 18, 0, tzinfo=PARIS)
MISSES = wrong_words(6, "matin")


async def switch_on(person: Person, *channels: str) -> None:
    response = await person.client.put(
        "/api/me/notification-prefs",
        json=[{"type": TYPE, "channel": channel, "enabled": True} for channel in channels],
    )
    assert response.status_code == 200, response.text


async def reminded() -> dict[object, dict[str, object]]:
    """Each reminder queued, by account: its payload."""
    return {n.account_id: n.payload for n in await notifications(TYPE)}


async def test_off_until_switched_on(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    fake_clock.set(SIX_PM)
    org = await make_org()
    cami = await person(org, "reader", "Cami")
    prefs = (await cami.client.get("/api/me/notification-prefs")).json()
    assert [p for p in prefs if p["type"] == TYPE] == [
        {"type": TYPE, "channel": "push", "enabled": False},
        {"type": TYPE, "channel": "email", "enabled": False},
    ]
    assert await wordle_reminders() == 0
    assert await notifications(TYPE) == []

    # Turned on, then off again: nothing either.
    await switch_on(cami, "push")
    await cami.client.put(
        "/api/me/notification-prefs", json=[{"type": TYPE, "channel": "push", "enabled": False}]
    )
    assert await wordle_reminders() == 0


async def test_at_six_pm_whoever_has_not_finished_is_reminded_once(
    make_org: MakeOrg,
    person: MakePerson,
    fake_clock: clock.FakeClock,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake_clock.set(SIX_PM - timedelta(hours=9))
    org = await make_org()
    await drawn(org, "matin", 2)
    cami = await person(org, "reader", "Cami")  # not begun
    leo = await person(org, "reader", "Léo")  # begun, two tries
    manon = await person(org, "reader", "Manon")  # won
    zoe = await person(org, "reader", "Zoé")  # lost
    await person(org, "journalist", "Hugo")  # never switched it on
    for each in (cami, leo, manon, zoe):
        await switch_on(each, "push", "email")
    await finish(leo, org, MISSES[:2], "")
    await finish(manon, org, MISSES[:1], "matin")
    await finish(zoe, org, MISSES, "")

    # Whose game the job looks at, run after run.
    looked: list[set[Any]] = []
    unfinished = minigames.wordle_unfinished

    async def watched(session: Any, members: Any, day: Any) -> Any:
        looked.append({member.account_id for member in members})
        return await unfinished(session, members, day)

    monkeypatch.setattr(minigames, "wordle_unfinished", watched)

    fake_clock.set(SIX_PM - timedelta(minutes=1))
    assert await wordle_reminders() == 0
    fake_clock.set(SIX_PM)
    assert await wordle_reminders() == 2
    # The worker runs each minute: once a day, and those reminded are not looked at again.
    assert await wordle_reminders() == 0
    assert looked == [
        {each.account.id for each in (cami, leo, manon, zoe)},
        {manon.account.id, zoe.account.id},
    ]
    fake_clock.advance(timedelta(hours=3))
    assert await wordle_reminders() == 0
    payloads = await reminded()
    assert set(payloads) == {cami.account.id, leo.account.id}
    assert payloads[cami.account.id] == {
        "org_id": str(org.id),
        "org_title": "Sophia Office",
        "member_id": str(cami.member.id),
        "day": "2026-11-16",
        "tries": 0,
        "streak": 0,
    }
    assert payloads[leo.account.id]["tries"] == 2
    keys = {n.dedupe_key for n in await notifications(TYPE)}
    assert f"{TYPE}:{org.id}:2026-11-16:{cami.account.id}" in keys
    assert {n.org_id for n in await notifications(TYPE)} == {org.id}

    # The next day, a new reminder at 18:00 only.
    fake_clock.set(SIX_PM + timedelta(days=1, hours=-1))
    assert await wordle_reminders() == 0
    fake_clock.set(SIX_PM + timedelta(days=1))
    assert await wordle_reminders() == 4


async def test_by_push_and_e_mail_until_midnight(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    fake_clock.set(SIX_PM - timedelta(hours=9))
    org = await make_org()
    await drawn(org, "matin", 4)
    cami = await person(org, "reader", "Cami")
    leo = await person(org, "reader", "Léo")
    await played(cami, "WWWW")
    await switch_on(cami, "push")
    await switch_on(leo, "email")
    await subscribe(cami)
    await subscribe(leo, "ordinateur")
    # Léo missed six times: a word of level 4 gives him the last chance.
    await finish(leo, org, MISSES, "")

    fake_clock.set(SIX_PM)
    await wordle_reminders()
    push = MemoryPushSender()
    sender = await send(push)
    [(endpoint, message, urgency)] = push.sent
    assert (endpoint, urgency) == ("https://fcm.googleapis.com/fcm/send/telephone", "normal")
    assert message == {
        "type": TYPE,
        "title": "Sophia Office · Wordle du jour",
        "body": "Tu n'as pas encore joué au Wordle du jour : le mot change à minuit."
        " Ta chaîne de 4 victoires t'attend.",
        "url": f"/o/{org.id}/jeux/wordle",
        "tag": f"{TYPE}:{org.id}",
        "icon": "/icon-192.png",
    }
    # A device that is off gets it until midnight, not the next morning (the simulated clock
    # runs on meanwhile).
    [ttl] = push.ttls
    assert timedelta(hours=6) - timedelta(minutes=1) < ttl <= timedelta(hours=6)

    [mail] = sender.sent
    assert mail.to == leo.account.email
    assert mail.subject == "Sophia Office · Wordle : le mot du jour t'attend"
    assert "il te reste un dernier essai avant minuit." in mail.text
    assert "Le mot du jour t'attend" in mail.html
    assert f"http://localhost:5173/o/{org.id}/jeux/wordle" in mail.html
    assert "http://localhost:5173/compte#notifications" in mail.text
    assert await states(TYPE) == {cami.account.id: "sent", leo.account.id: "sent"}


async def test_a_game_finished_or_a_new_day_before_it_leaves_skips_it(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    fake_clock.set(SIX_PM)
    org = await make_org()
    await drawn(org, "matin", 2)
    cami = await person(org, "reader", "Cami")
    await switch_on(cami, "email")
    await guess(cami, org.id, MISSES[0])
    assert await wordle_reminders() == 1
    # Found before the worker sends: nothing left to remind.
    await finish(cami, org, [], "matin")
    assert emailed(await send()) == []
    assert await states(TYPE) == {cami.account.id: "skipped"}

    # Queued just before midnight and sent after: the word changed.
    leo = await person(org, "reader", "Léo")
    await switch_on(leo, "email")
    fake_clock.set(SIX_PM + timedelta(hours=5, minutes=59))
    assert await wordle_reminders() == 1
    fake_clock.advance(timedelta(minutes=2))
    assert emailed(await send()) == []
    assert (await states(TYPE))[leo.account.id] == "skipped"


async def test_each_newsroom_reminds_of_its_own_game(
    make_org: MakeOrg, person: MakePerson, make_member: MakeMember, fake_clock: clock.FakeClock
) -> None:
    fake_clock.set(SIX_PM - timedelta(hours=1))
    org, other = await make_org(), await make_org("Antibes Matin")
    await drawn(org, "matin", 2)
    cami = await person(org, "reader", "Cami")
    await make_member(other, "reader", account=cami.account, pseudo="Cami")
    await switch_on(cami, "email")
    # Played in Sophia Office only.
    await finish(cami, org, [], "matin")

    fake_clock.set(SIX_PM)
    assert await wordle_reminders() == 1
    [queued] = await notifications(TYPE)
    assert (queued.org_id, queued.payload["org_title"]) == (other.id, "Antibes Matin")
    [mail] = (await send()).sent
    assert mail.subject == "Antibes Matin · Wordle : le mot du jour t'attend"

    # A newsroom deleted, or left: no reminder there.
    async with transaction() as session:
        await session.execute(
            update(Organisation).where(Organisation.id == other.id).values(deleted_at=clock.now())
        )
    leo = await person(org, "reader", "Léo")
    await switch_on(leo, "email")
    async with transaction() as session:
        await session.execute(
            update(Membership).where(Membership.id == leo.member.id).values(status="left")
        )
    fake_clock.set(SIX_PM + timedelta(days=1))
    assert await wordle_reminders() == 1
    assert {n.org_id for n in await notifications(TYPE)} == {other.id, org.id}


async def test_switched_on_in_the_evening_the_day_is_not_lost(
    make_org: MakeOrg, person: MakePerson, fake_clock: clock.FakeClock
) -> None:
    fake_clock.set(SIX_PM)
    org = await make_org()
    cami = await person(org, "reader", "Cami")
    assert await wordle_reminders() == 0
    fake_clock.set(SIX_PM + timedelta(hours=2))
    await switch_on(cami, "push")
    assert await wordle_reminders() == 1
    assert set(await reminded()) == {cami.account.id}


async def test_never_in_the_apps_bubbles(
    make_org: MakeOrg,
    person: MakePerson,
    fake_clock: clock.FakeClock,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake_clock.set(SIX_PM)
    org = await make_org()
    cami = await person(org, "reader", "Cami")
    await switch_on(cami, "email")
    events: list[str] = []
    publish = bus.publish

    async def recorded(*args: Any, **kwargs: Any) -> None:
        events.append(args[1])
        await publish(*args, **kwargs)

    monkeypatch.setattr(bus, "publish", recorded)
    assert await wordle_reminders() == 1
    # The bubbles do not move: none counts it.
    assert "notification.created" not in events
    await send()
    assert await states(TYPE) == {cami.account.id: "sent"}

    base = f"/api/orgs/{org.id}/notifications"
    assert (await cami.client.get(base)).json() == {"unread": 0, "items": []}
    assert (await cami.client.get(f"{base}/unread")).json() == {"total": 0, "pronos": []}
    [membership] = (await cami.client.get("/api/me")).json()["memberships"]
    assert membership["waiting"] == 0
