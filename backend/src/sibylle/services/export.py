"""Everything Sibylle keeps about an account, as one file (US11, principle I): the account, then
each newsroom with its membership, bets, laurels, coins, collection, trophies, messages and
reports.

What is only marked deleted is still kept, so it stays here with its mark, as a membership that
left (`left_at`) or a replaced bet (`replaced_at`): the bets, laurels, messages and reports of a
deleted prono carry `prono_deleted_at`. Only what is erased for good, a deleted message, is gone.
"""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from sibylle import clock
from sibylle.db.models import (
    Account,
    Bet,
    CatalogItem,
    CoinEntry,
    LedgerEntry,
    Membership,
    Message,
    MessageLike,
    Organisation,
    OwnedItem,
    Prono,
    PronoOption,
    Report,
    Season,
    Trophy,
)
from sibylle.services import notifications
from sibylle.services.pronos import answer_of


async def export(session: AsyncSession, account: Account) -> dict[str, Any]:
    rows = await session.execute(
        select(Organisation, Membership)
        .join(Membership, Membership.org_id == Organisation.id)
        .where(Membership.account_id == account.id)
        .order_by(Membership.joined_at)
    )
    return {
        "exported_at": clock.now(),
        "account": {
            "email": account.email,
            "first_name": account.first_name,
            "last_name": account.last_name,
            "email_verified_at": account.email_verified_at,
            "locale": account.locale,
            "theme": account.theme,
            "reduce_motion": account.reduce_motion,
            "created_at": account.created_at,
        },
        "newsrooms": [await _newsroom(session, org, member) for org, member in rows.all()],
        "notification_prefs": [
            {"type": type, "channel": channel, "enabled": enabled}
            for type, channel, enabled in await notifications.prefs(session, account.id)
        ],
        # The endpoint stays out: it is the device's address at its push service.
        "push_devices": [
            {
                "user_agent": device.user_agent,
                "created_at": device.created_at,
                "last_success_at": device.last_success_at,
            }
            for device in await notifications.devices(session, account.id)
        ],
    }


async def _deleted_pronos(
    session: AsyncSession, org_id: uuid.UUID
) -> dict[uuid.UUID, datetime | None]:
    """The newsroom's deleted pronos, with when they were deleted."""
    rows = await session.execute(
        select(Prono.id, Prono.deleted_at).where(
            Prono.org_id == org_id, Prono.deleted_at.is_not(None)
        )
    )
    return {prono_id: deleted_at for prono_id, deleted_at in rows}


async def _newsroom(session: AsyncSession, org: Organisation, member: Membership) -> dict[str, Any]:
    deleted = await _deleted_pronos(session, org.id)
    return {
        "newsroom": {"id": org.id, "title": org.title},
        "membership": {
            "pseudo": member.pseudo,
            "role": member.role,
            "status": member.status,
            "avatar": member.avatar,
            "showcase": member.showcase,
            "card_public": member.card_public,
            "joined_at": member.joined_at,
            "left_at": member.left_at,
            "balance": member.balance,
            "season_score": member.season_score,
            "coins": member.coins,
        },
        "bets": await _bets(session, member.id),
        "laurels": await _laurels(session, member.id),
        "coins": [
            {
                "kind": entry.kind,
                "amount": entry.amount,
                "week_start": entry.week_start,
                # The season whose end converted the gold laurels.
                "season": {"year": year, "name": name} if year is not None else None,
                "gold": entry.gold,
                "item_key": entry.item_key,
                "prono_id": entry.prono_id,
                "laurel_kind": entry.laurel_kind,
                "created_at": entry.created_at,
            }
            for entry, year, name in await session.execute(
                select(CoinEntry, Season.year, Season.name)
                .outerjoin(Season, Season.id == CoinEntry.season_id)
                .where(CoinEntry.membership_id == member.id)
                .order_by(CoinEntry.id)
            )
        ],
        "collection": [
            {"key": item.key, "kind": item.kind, "source": owned.source, "at": owned.acquired_at}
            for owned, item in await session.execute(
                select(OwnedItem, CatalogItem)
                .join(CatalogItem, CatalogItem.id == OwnedItem.item_id)
                .where(OwnedItem.membership_id == member.id)
                .order_by(OwnedItem.acquired_at)
            )
        ],
        "trophies": [
            {
                "season": f"{season.name} {season.year}",
                "score": trophy.score,
                "rank": trophy.rank,
                "podium": trophy.podium,
            }
            for trophy, season in await session.execute(
                select(Trophy, Season)
                .join(Season, Season.id == Trophy.season_id)
                .where(Trophy.membership_id == member.id)
                .order_by(Season.starts_at)
            )
        ],
        "messages": [
            {
                "prono_id": message.prono_id,
                "prono_deleted_at": deleted.get(message.prono_id) if message.prono_id else None,
                "brief_id": message.brief_id,
                "body": message.body,
                "created_at": message.created_at,
                "likes": int(likes),
            }
            for message, likes in await session.execute(
                select(Message, func.count(MessageLike.membership_id))
                .outerjoin(MessageLike, MessageLike.message_id == Message.id)
                .where(Message.membership_id == member.id)
                .group_by(Message.id)
                .order_by(Message.id)
            )
        ],
        "reports": [
            {
                "prono_id": report.prono_id,
                "prono_deleted_at": deleted.get(report.prono_id),
                "kind": report.kind,
                "message": report.message,
                "state": report.state,
                "resolution_note": report.resolution_note,
                "created_at": report.created_at,
            }
            for report in await session.scalars(
                select(Report)
                .where(Report.reporter_membership_id == member.id)
                .order_by(Report.created_at)
            )
        ],
    }


async def _bets(session: AsyncSession, member_id: uuid.UUID) -> list[dict[str, Any]]:
    rows = (
        await session.execute(
            select(Bet, Prono)
            .join(Prono, Prono.id == Bet.prono_id)
            .where(Bet.membership_id == member_id)
            .order_by(Bet.placed_at)
        )
    ).all()
    labels = {
        option_id: label
        for option_id, label in await session.execute(
            select(PronoOption.id, PronoOption.label).where(
                PronoOption.prono_id.in_({prono.id for _, prono in rows})
            )
        )
    }
    return [
        {
            "prono_id": prono.id,
            "question": prono.question,
            "prono_deleted_at": prono.deleted_at,
            "answer": answer_of(bet, prono, labels),
            "stake": bet.stake,
            "placed_at": bet.placed_at,
            "replaced_at": bet.superseded_at,
            "outcome": bet.outcome,
            "payout": bet.payout,
            "in_coins": bet.in_coins,
        }
        for bet, prono in rows
    ]


async def _laurels(session: AsyncSession, member_id: uuid.UUID) -> list[dict[str, Any]]:
    rows = await session.execute(
        select(LedgerEntry, Prono.question, Prono.deleted_at)
        .outerjoin(Prono, Prono.id == LedgerEntry.prono_id)
        .where(LedgerEntry.membership_id == member_id)
        .order_by(LedgerEntry.id)
    )
    return [
        {
            "kind": entry.kind,
            "amount": entry.amount,
            "score_delta": entry.score_delta,
            "reason": entry.reason,
            "question": question,
            "prono_deleted_at": deleted_at,
            "created_at": entry.created_at,
        }
        for entry, question, deleted_at in rows
    ]
