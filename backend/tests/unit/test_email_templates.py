import html
import re

import pytest

from sibylle.notify.email import Renderer

pytestmark = pytest.mark.unit

LINK = "https://sibylle.exemple.fr/rejoindre/jeton-de-test"
# The address check and the new password are Keycloak's e-mails now (keycloak/theme/email).
CASES = {
    "invitation": (
        {
            "to": "cami@exemple.fr",
            "inviter_pseudo": "Inès",
            "org_title": "Sophia Office",
            "link": LINK,
        },
        "Inès t'invite dans la rédaction Sophia Office",
    ),
}


@pytest.mark.parametrize("template", sorted(CASES))
def test_transactional_emails_render(template: str) -> None:
    payload, subject = CASES[template]
    mail = Renderer().render(template, "cami@exemple.fr", payload)
    assert mail.subject == subject
    assert LINK in mail.text and LINK in mail.html
    # Nothing is loaded from elsewhere: no remote image, no stylesheet, no script.
    assert not re.search(r"<(img|link|script)\b", mail.html)
    assert "https://" not in mail.html.replace(LINK, "")


def test_the_invitation_tells_the_role() -> None:
    renderer = Renderer()
    reader = renderer.render(
        "invitation", "x@exemple.fr", {**CASES["invitation"][0], "role": "reader"}
    )
    assert "Tu y entreras" not in reader.text
    journalist = renderer.render(
        "invitation", "x@exemple.fr", {**CASES["invitation"][0], "role": "journalist"}
    )
    assert "Tu y entreras comme journaliste" in journalist.text
    assert "<strong>journaliste</strong>" in journalist.html
    editor = renderer.render(
        "invitation", "x@exemple.fr", {**CASES["invitation"][0], "role": "editor"}
    )
    assert "Tu y entreras à la rédaction en chef" in editor.text


def test_html_escapes_what_members_typed() -> None:
    payload = {**CASES["invitation"][0], "org_title": "<b>Rédac</b>"}
    mail = Renderer().render("invitation", "x@exemple.fr", payload)
    assert "<b>Rédac</b>" not in mail.html
    assert "&lt;b&gt;Rédac&lt;/b&gt;" in mail.html


ORIGIN = "http://localhost:5173"
ABOUT = {
    "org_id": "org",
    "org_title": "Sophia Office",
    "prono_id": "prono",
    "question": "Nice ou Monaco samedi ?",
    "member_id": "membre",
}
NOTIFICATIONS = {
    "new_prono": {},
    "closing_soon": {},
    "result": {"kind": "resolution", "seq": 1, "result": "Nice", "outcome": "won", "payout": 1},
    "designation_reminder": {"relaunch": 0},
    "report": {"report_id": "signalement", "kind": "content"},
    "mention": {"message_id": "message", "author": "Hugo"},
    "discussion": {"message_id": "message", "author": "Hugo"},
}


@pytest.mark.parametrize("type", sorted(NOTIFICATIONS))
def test_notification_emails_render(type: str) -> None:
    from sibylle.db.models import Notification
    from sibylle.notify.messages import email_values

    notification = Notification(type=type, payload={**ABOUT, **NOTIFICATIONS[type]})
    mail = Renderer().render(type, "cami@exemple.fr", email_values(notification, "fr"))
    assert mail.subject.startswith("Sophia Office · ")
    target = "reglages/signalements" if type == "report" else "pronos/prono"
    prono, prefs = f"{ORIGIN}/o/org/{target}", f"{ORIGIN}/compte#notifications"
    for link in (prono, prefs):
        assert link in mail.text and link in mail.html
    assert "Nice ou Monaco samedi ?" in mail.html
    assert not re.search(r"<(img|link|script)\b", mail.html)
    assert not re.search(r"https?://(?!localhost:5173/)", mail.html)


def test_a_single_laurel_is_singular() -> None:
    from sibylle.db.models import Notification
    from sibylle.notify.messages import lead

    notification = Notification(type="result", payload={**ABOUT, **NOTIFICATIONS["result"]})
    assert lead(notification, "fr") == "Résultat : Nice. Tu gagnes 1 laurier."


@pytest.mark.parametrize(
    ("result", "text"),
    [
        (
            {"kind": "resolution", "outcome": "won", "payout": 40},
            "Résultat : Nice. Ta saison de pari est close : tu gagnes 40 pièces.",
        ),
        (
            {"kind": "correction", "outcome": "won", "payout": 1},
            "Résultat corrigé : Nice. Ta saison de pari est close : tu gagnes 1 pièce.",
        ),
        (
            {"kind": "cancellation", "outcome": "refunded", "payout": 0},
            "Prono annulé : ta saison de pari est close, ta mise t'est rendue en pièces.",
        ),
        (
            {"kind": "resolution", "outcome": "lost", "payout": 0},
            "Résultat : Nice. Pas cette fois.",
        ),
    ],
)
def test_a_bet_of_a_closed_season_says_it_pays_in_coins(
    result: dict[str, object], text: str
) -> None:
    from sibylle.db.models import Notification
    from sibylle.notify.messages import lead

    payload = {**ABOUT, **NOTIFICATIONS["result"], **result, "in_coins": True}
    assert lead(Notification(type="result", payload=payload), "fr") == text


WORDLE = {
    "org_id": "org",
    "org_title": "Sophia Office",
    "member_id": "membre",
    "day": "2026-11-16",
    "tries": 0,
    "streak": 0,
}


def test_the_wordle_reminder_email_leads_to_the_game() -> None:
    from sibylle.db.models import Notification
    from sibylle.notify.messages import email_values

    notification = Notification(type="wordle_reminder", payload=WORDLE)
    mail = Renderer().render("wordle_reminder", "cami@exemple.fr", email_values(notification, "fr"))
    assert mail.subject == "Sophia Office · Wordle : le mot du jour t'attend"
    game, prefs = f"{ORIGIN}/o/org/jeux/wordle", f"{ORIGIN}/compte#notifications"
    for link in (game, prefs):
        assert link in mail.text and link in mail.html
    # The HTML escapes the apostrophes.
    for text in (mail.text, html.unescape(mail.html)):
        assert "WORDLE DU JOUR · SOPHIA OFFICE" in text
        assert "Le mot du jour t'attend" in text
        assert "Tu n'as pas encore joué au Wordle du jour : le mot change à minuit." in text
        assert "Jouer au Wordle" in text
    assert not re.search(r"<(img|link|script)\b", mail.html)
    assert not re.search(r"https?://(?!localhost:5173/)", mail.html)


@pytest.mark.parametrize(
    ("tries", "streak", "text"),
    [
        (0, 0, "Tu n'as pas encore joué au Wordle du jour : le mot change à minuit."),
        (0, 1, "Tu n'as pas encore joué au Wordle du jour : le mot change à minuit."),
        (
            0,
            2,
            "Tu n'as pas encore joué au Wordle du jour : le mot change à minuit."
            " Ta chaîne de 2 victoires t'attend.",
        ),
        (3, 0, "Ta partie du jour n'est pas finie : il te reste 3 essais avant minuit."),
        (5, 0, "Ta partie du jour n'est pas finie : il te reste un dernier essai avant minuit."),
        # Six missed and still on: the last chance's seventh.
        (
            6,
            12,
            "Ta partie du jour n'est pas finie : il te reste un dernier essai avant minuit."
            " Ta chaîne de 12 victoires t'attend.",
        ),
    ],
)
def test_the_wordle_reminder_says_what_is_left_to_play(tries: int, streak: int, text: str) -> None:
    from sibylle.db.models import Notification
    from sibylle.notify.messages import lead, push_message

    notification = Notification(
        type="wordle_reminder", payload={**WORDLE, "tries": tries, "streak": streak}
    )
    assert lead(notification, "fr") == text
    assert push_message(notification, "fr") == {
        "type": "wordle_reminder",
        "title": "Sophia Office · Wordle du jour",
        "body": text,
        "url": "/o/org/jeux/wordle",
        "tag": "wordle_reminder:org",
        "icon": "/icon-192.png",
    }


BRIEF = {
    "org_id": "org",
    "org_title": "Sophia Office",
    "member_id": "membre",
    "brief_id": "breve",
    "title": "Les brèves débarquent sur Sibylle",
    "subtitle": "Des nouvelles courtes, en image",
    "author": "Inès",
}


def test_the_new_brief_email_and_push_lead_to_the_brief() -> None:
    from sibylle.db.models import Notification
    from sibylle.notify.messages import email_values, push_message

    notification = Notification(type="new_brief", payload=BRIEF)
    mail = Renderer().render("new_brief", "cami@exemple.fr", email_values(notification, "fr"))
    assert mail.subject == "Sophia Office · Brève : Les brèves débarquent sur Sibylle"
    brief, prefs = f"{ORIGIN}/o/org/breves/breve", f"{ORIGIN}/compte#notifications"
    for link in (brief, prefs):
        assert link in mail.text and link in mail.html
    for text in (mail.text, html.unescape(mail.html)):
        assert "NOUVELLE BRÈVE · SOPHIA OFFICE" in text
        assert "Les brèves débarquent sur Sibylle" in text
        assert "Inès vient de publier une brève à la une." in text
        assert "Lire la brève" in text
    assert not re.search(r"<(img|link|script)\b", mail.html)
    assert push_message(notification, "fr") == {
        "type": "new_brief",
        "title": "Sophia Office · Nouvelle brève",
        "body": "Les brèves débarquent sur Sibylle · par Inès",
        "url": "/o/org/breves/breve",
        "tag": "new_brief:breve",
        "icon": "/icon-192.png",
    }
