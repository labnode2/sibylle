"""The collection: buying colours, frames, animations and balls with coins, secret codes, and the
press card that shows a member's statistics, trophies and collection."""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import func, or_, select, tuple_
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from sibylle import clock
from sibylle.api.errors import AppError
from sibylle.db.models import (
    Bet,
    CatalogItem,
    Membership,
    Organisation,
    OwnedItem,
    Season,
    SecretCode,
    SecretCodeRedemption,
    Trophy,
    WheelSpin,
)
from sibylle.domain.coins import CoinKind
from sibylle.services import coins, deals, ledger, streaks, wheel
from sibylle.services.security import token_hash

_KIND_ORDER = {"color": 0, "frame": 1, "animation": 2, "ball": 3}


def _order(item: CatalogItem) -> tuple[int, int, str]:
    return _KIND_ORDER[item.kind], int(item.data.get("index", 0)), item.key


async def _owned(session: AsyncSession, member: Membership) -> list[tuple[OwnedItem, CatalogItem]]:
    rows = await session.execute(
        select(OwnedItem, CatalogItem)
        .join(CatalogItem, CatalogItem.id == OwnedItem.item_id)
        .where(OwnedItem.membership_id == member.id)
        .order_by(OwnedItem.acquired_at, OwnedItem.id)
    )
    return [(owned, item) for owned, item in rows]


async def catalog(session: AsyncSession, member: Membership) -> list[tuple[CatalogItem, bool]]:
    """What is on sale, and what the member owns (a secret code's surprise shows once owned)."""
    owned_ids = select(OwnedItem.item_id).where(OwnedItem.membership_id == member.id)
    items = (
        await session.scalars(
            select(CatalogItem).where(
                CatalogItem.active,
                or_(CatalogItem.price.is_not(None), CatalogItem.id.in_(owned_ids)),
            )
        )
    ).all()
    mine = {item.id for _, item in await _owned(session, member)}
    return [(item, item.id in mine) for item in sorted(items, key=_order)]


async def unlocked_colors(session: AsyncSession, member: Membership) -> set[int]:
    """Palette indices beyond the base palette that the member owns."""
    data = await session.scalars(
        select(CatalogItem.data)
        .join(OwnedItem, OwnedItem.item_id == CatalogItem.id)
        .where(OwnedItem.membership_id == member.id, CatalogItem.kind == "color")
    )
    return {int(d["index"]) for d in data}


async def owned_wearable(
    session: AsyncSession, member: Membership, item_id: uuid.UUID, kind: str
) -> CatalogItem:
    """A frame or an animation of the member's collection, to wear around the avatar."""
    item = await session.scalar(
        select(CatalogItem)
        .join(OwnedItem, OwnedItem.item_id == CatalogItem.id)
        .where(
            OwnedItem.membership_id == member.id,
            CatalogItem.id == item_id,
            CatalogItem.kind == kind,
        )
    )
    if item is None:
        raise AppError("validation_error", {f"avatar_{kind}_item_id": "not_owned"})
    return item


async def buy(
    session: AsyncSession,
    member: Membership,
    item_id: uuid.UUID,
    *,
    shown_price: int | None = None,
) -> tuple[OwnedItem, CatalogItem, int]:
    """Pays this week's price in coins (laurels and score stay) and adds the item to the
    collection; a coupon of la roue de la fortune lowers it when it beats the deal of the week,
    and is used then. `shown_price`, the price the screen showed, must still be the price."""
    item = await session.scalar(
        select(CatalogItem).where(
            CatalogItem.id == item_id, CatalogItem.active, CatalogItem.price.is_not(None)
        )
    )
    if item is None:
        raise AppError("not_found")
    deal = await deals.this_week(session, member.org_id)
    # Locked first: the member's coupons are read and used under the lock.
    member = await ledger.lock_member(session, member.id)
    price, coupon = wheel.offer(item, deal, await wheel.unused_coupons(session, member.id))
    if price is None:
        raise AppError("not_found")
    if shown_price is not None and shown_price != price:
        raise AppError("price_changed")
    already = await session.scalar(
        select(OwnedItem.id).where(
            OwnedItem.membership_id == member.id, OwnedItem.item_id == item.id
        )
    )
    if already is not None:
        raise AppError("invalid_state")
    if member.coins < price:
        raise AppError("insufficient_coins")
    await coins.append(session, member.id, CoinKind.PURCHASE, -price, item_key=item.key)
    if coupon is not None:
        coupon.used_at = clock.now()
        coupon.used_item_id = item.id
    owned = OwnedItem(membership_id=member.id, item_id=item.id, source="purchase")
    session.add(owned)
    await session.flush()
    return owned, item, member.coins


def _fingerprint(code: str) -> str:
    """Codes are typed loosely: spaces around and letter case do not count."""
    return token_hash(code.strip().upper())


async def add_secret_code(
    session: AsyncSession, code: str, item_key: str, *, expires_at: datetime | None = None
) -> SecretCode:
    item = await session.scalar(select(CatalogItem).where(CatalogItem.key == item_key))
    if item is None:
        raise LookupError(f"no catalog item {item_key!r}")
    secret = SecretCode(code_hash=_fingerprint(code), item_id=item.id, expires_at=expires_at)
    session.add(secret)
    await session.flush()
    return secret


async def redeem(session: AsyncSession, member: Membership, code: str) -> CatalogItem:
    """Unlocks a code's surprise, once per member and before the code expires."""
    secret = await session.scalar(
        select(SecretCode).where(SecretCode.code_hash == _fingerprint(code), SecretCode.active)
    )
    if secret is None:
        raise AppError("validation_error", {"code": "unknown"})
    if secret.expires_at is not None and secret.expires_at <= clock.now():
        raise AppError("validation_error", {"code": "expired"})
    item = await session.get(CatalogItem, secret.item_id)
    assert item is not None
    used = await session.execute(
        insert(SecretCodeRedemption)
        .values(id=uuid.uuid4(), secret_code_id=secret.id, membership_id=member.id)
        .on_conflict_do_nothing()
        .returning(SecretCodeRedemption.id)
    )
    if used.scalar() is None:
        raise AppError("invalid_state")
    owned = await session.execute(
        insert(OwnedItem)
        .values(id=uuid.uuid4(), membership_id=member.id, item_id=item.id, source="secret_code")
        .on_conflict_do_nothing()
        .returning(OwnedItem.id)
    )
    if owned.scalar() is None:
        raise AppError("invalid_state")
    return item


# The press card


async def _stats(session: AsyncSession, member: Membership) -> dict[str, Any]:
    active = Bet.superseded_at.is_(None)
    played, settled, wins = (
        await session.execute(
            select(
                func.count(func.distinct(Bet.prono_id)),
                func.count().filter(active, Bet.outcome.in_(("won", "lost"))),
                func.count().filter(active, Bet.outcome == "won"),
            ).where(Bet.membership_id == member.id)
        )
    ).one()
    chain = await streaks.of_member(session, member)
    return {
        # The green laurels, as the date bar shows them: the balance, what the member can stake.
        "laurels": member.balance,
        "pronos_played": int(played),
        "settled": int(settled),
        "wins": int(wins),
        "success_rate": round(100 * wins / settled) if settled else None,
        "streak": chain.current,
        "best_streak": chain.best,
    }


async def _card_number(session: AsyncSession, member: Membership) -> str:
    """The member's rank of arrival in the newsroom, on four digits."""
    before = await session.scalar(
        select(func.count())
        .select_from(Membership)
        .where(
            Membership.org_id == member.org_id,
            tuple_(Membership.joined_at, Membership.id) < (member.joined_at, member.id),
        )
    )
    return f"{int(before or 0) + 1:04d}"


# The press card shows at most three things the member chose: objects of the collection
# (bought or unlocked), engraved trophies and the gold plaques of la roue de la fortune's Scoop.
SHOWCASE_MAX = 3


def _trophy_view(trophy: Trophy, season: Season) -> dict[str, Any]:
    return {
        "id": trophy.id,
        "season": {"year": season.year, "name": season.name},
        "score": trophy.score,
        "rank": trophy.rank,
        "podium": trophy.podium,
    }


async def checked_showcase(
    session: AsyncSession, member: Membership, refs: list[tuple[str, uuid.UUID]]
) -> list[dict[str, str]]:
    """The member's choice, kept only if every object, trophy and plaque is theirs."""
    if len(refs) > SHOWCASE_MAX:
        raise AppError("validation_error", {"showcase": "too_many"})
    if len(set(refs)) != len(refs):
        raise AppError("validation_error", {"showcase": "duplicate"})
    items = {ref for kind, ref in refs if kind == "item"}
    trophies = {ref for kind, ref in refs if kind == "trophy"}
    owned = set(
        (
            await session.scalars(
                select(OwnedItem.item_id).where(
                    OwnedItem.membership_id == member.id, OwnedItem.item_id.in_(items)
                )
            )
        ).all()
    )
    won = set(
        (
            await session.scalars(
                select(Trophy.id).where(Trophy.membership_id == member.id, Trophy.id.in_(trophies))
            )
        ).all()
    )
    plaques = {ref for kind, ref in refs if kind == "plaque"}
    engraved = set(
        (
            await session.scalars(
                select(WheelSpin.id).where(
                    WheelSpin.membership_id == member.id,
                    WheelSpin.scoop_number.is_not(None),
                    WheelSpin.id.in_(plaques),
                )
            )
        ).all()
    )
    if items - owned or trophies - won or plaques - engraved:
        raise AppError("validation_error", {"showcase": "not_owned"})
    return [{"kind": kind, "id": str(ref)} for kind, ref in refs]


async def _showcase(session: AsyncSession, member: Membership) -> list[dict[str, Any]]:
    """The chosen things, in their order; one that is no longer the member's is left out."""
    refs = [(entry["kind"], uuid.UUID(entry["id"])) for entry in member.showcase or []]
    items = {
        item.id: item
        for item in (
            await session.scalars(
                select(CatalogItem)
                .join(OwnedItem, OwnedItem.item_id == CatalogItem.id)
                .where(
                    OwnedItem.membership_id == member.id,
                    CatalogItem.id.in_([ref for kind, ref in refs if kind == "item"]),
                )
            )
        ).all()
    }
    trophies = {
        trophy.id: _trophy_view(trophy, season)
        for trophy, season in await session.execute(
            select(Trophy, Season)
            .join(Season, Season.id == Trophy.season_id)
            .where(
                Trophy.membership_id == member.id,
                Trophy.id.in_([ref for kind, ref in refs if kind == "trophy"]),
            )
        )
    }
    plaques = {plaque["id"]: plaque for plaque in await wheel.plaques(session, member.id)}
    shown: list[dict[str, Any]] = []
    for kind, ref in refs:
        if kind == "item" and ref in items:
            shown.append({"kind": "item", "item": items[ref]})
        elif kind == "trophy" and ref in trophies:
            shown.append({"kind": "trophy", "trophy": trophies[ref]})
        elif kind == "plaque" and ref in plaques:
            shown.append({"kind": "plaque", "plaque": plaques[ref]})
    return shown


async def card_face(session: AsyncSession, member: Membership) -> dict[str, Any]:
    """What the card itself shows: its number, the figures and the things put forward."""
    return {
        "card_number": await _card_number(session, member),
        "stats": await _stats(session, member),
        "showcase": await _showcase(session, member),
    }


async def press_card(session: AsyncSession, member: Membership) -> dict[str, Any]:
    trophies = await session.execute(
        select(Trophy, Season)
        .join(Season, Season.id == Trophy.season_id)
        .where(Trophy.membership_id == member.id)
        .order_by(Season.starts_at)
    )
    return {
        "member": member,
        **await card_face(session, member),
        "trophies": [_trophy_view(trophy, season) for trophy, season in trophies],
        "plaques": await wheel.plaques(session, member.id),
        "collection": await _owned(session, member),
    }


async def public_card(session: AsyncSession, token: str) -> tuple[Organisation, Membership]:
    """The card behind a public link (US15), while its member keeps it public and stays in a
    newsroom that still exists; otherwise not_found, as for a link that never existed."""
    found = (
        await session.execute(
            select(Organisation, Membership)
            .join(Membership, Membership.org_id == Organisation.id)
            .where(
                Membership.card_token == token,
                Membership.card_public.is_(True),
                Membership.status == "active",
                Organisation.deleted_at.is_(None),
            )
        )
    ).one_or_none()
    if found is None:
        raise AppError("not_found")
    org, member = found
    return org, member
