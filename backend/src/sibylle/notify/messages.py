"""What the notifications say, in the account's language: the push message
(contracts/notifications.md) and the values of the e-mail templates."""

from typing import Any

from sibylle.config import get_settings
from sibylle.db.models import Notification
from sibylle.domain.minigames import wordle_tries_left
from sibylle.domain.notifications import NotificationType
from sibylle.domain.streaks import SHOWN_FROM
from sibylle.i18n import t

ICON = "/icon-192.png"
# The account's settings, where each notification e-mail leads.
PREFS_PATH = "/compte#notifications"


def prono_path(payload: dict[str, Any]) -> str:
    return f"/o/{payload['org_id']}/pronos/{payload['prono_id']}"


def reports_path(payload: dict[str, Any]) -> str:
    """The newsroom's reports page (ReportsPage), where the report is handled."""
    return f"/o/{payload['org_id']}/reglages/signalements"


def wordle_path(payload: dict[str, Any]) -> str:
    """The newsroom's Wordle (WordlePage)."""
    return f"/o/{payload['org_id']}/jeux/wordle"


def brief_path(payload: dict[str, Any]) -> str:
    """The brief's page (BriefPage): a new brief, or a message in its discussion."""
    return f"/o/{payload['org_id']}/breves/{payload['brief_id']}"


def path(notification: Notification) -> str:
    """Where the notification leads: the reports page for a report, the Wordle for its reminder,
    the brief for a new brief or a message under it, otherwise the prono."""
    if notification.type == NotificationType.REPORT:
        return reports_path(notification.payload)
    if notification.type == NotificationType.WORDLE_REMINDER:
        return wordle_path(notification.payload)
    if "brief_id" in notification.payload:
        return brief_path(notification.payload)
    return prono_path(notification.payload)


def _result_key(payload: dict[str, Any]) -> str:
    # A bet whose season was closed before the result: what it brings comes in coins.
    coins = "_coins" if payload.get("in_coins") else ""
    if payload["kind"] == "cancellation":
        return f"cancelled{coins}"
    # The result is taken back: nothing won or lost yet, the stake waits for a new one.
    if payload["kind"] == "result_cancellation":
        return f"result_cancelled{coins}"
    prefix = "corrected_" if payload["kind"] == "correction" else ""
    if payload["outcome"] != "won":
        return f"{prefix}lost"
    return f"{prefix}won{coins}_{'one' if payload['payout'] <= 1 else 'other'}"


def _wordle_lead(payload: dict[str, Any], locale: str) -> str:
    """The game not begun, or the tries left in it; then the chain of wins that waits, once the
    game shows its flame."""
    if payload["tries"] == 0:
        text = t("notify.wordle_reminder.new", locale, **payload)
    else:
        left = wordle_tries_left(payload["tries"])
        key = f"notify.wordle_reminder.begun_{'one' if left == 1 else 'other'}"
        text = t(key, locale, **payload, tries_left=left)
    if payload["streak"] >= SHOWN_FROM:
        text += " " + t("notify.wordle_reminder.streak", locale, **payload)
    return text


def lead(notification: Notification, locale: str) -> str:
    """The sentence after the question: the e-mail's lead, and the end of the push message. The
    Wordle reminder, about no prono, has only this."""
    payload = notification.payload
    if notification.type == NotificationType.RESULT:
        return t(f"notify.result.{_result_key(payload)}", locale, **payload)
    if notification.type == NotificationType.REPORT:
        return t(f"notify.report.{payload['kind']}", locale, **payload)
    if notification.type == NotificationType.WORDLE_REMINDER:
        return _wordle_lead(payload, locale)
    return t(f"notify.{notification.type}.lead", locale, **payload)


def headline(notification: Notification, locale: str) -> str:
    """What the e-mail shows first, in large: the prono's question, the brief's title (a new
    brief's, or the `question` of a message in its discussion), or the reminder's own line."""
    if notification.type == NotificationType.WORDLE_REMINDER:
        return t("notify.wordle_reminder.headline", locale, **notification.payload)
    if notification.type == NotificationType.NEW_BRIEF:
        title: str = notification.payload["title"]
        return title
    question: str = notification.payload["question"]
    return question


def _tag(notification: Notification) -> str:
    """A newer message about the same prono (or report, brief, or newsroom's Wordle) replaces
    the older one on the device."""
    payload = notification.payload
    if notification.type == NotificationType.WORDLE_REMINDER:
        return f"{notification.type}:{payload['org_id']}"
    about = payload.get("report_id") or payload.get("brief_id") or payload["prono_id"]
    return f"{notification.type}:{about}"


def push_message(notification: Notification, locale: str) -> dict[str, str]:
    payload = notification.payload
    body = lead(notification, locale)
    if notification.type == NotificationType.NEW_BRIEF:
        body = t("notify.new_brief.body", locale, **payload)
    elif notification.type != NotificationType.WORDLE_REMINDER:
        body = t("notify.body", locale, question=payload["question"], lead=body)
    return {
        "type": notification.type,
        "title": t(f"notify.{notification.type}.title", locale, **payload),
        "body": body,
        "url": path(notification),
        "tag": _tag(notification),
        "icon": ICON,
    }


def email_values(notification: Notification, locale: str) -> dict[str, Any]:
    origin = get_settings().public_origin
    return {
        **notification.payload,
        "headline": headline(notification, locale),
        "lead": lead(notification, locale),
        "link": origin + path(notification),
        "prefs_link": origin + PREFS_PATH,
    }
