"""La roue de la fortune (domain/wheel.py): the member's spins, the draw and what it gives, the
coupons a purchase may use, and the gold plaques of the Scoop."""

import random
import uuid
from collections.abc import Callable, Sequence
from datetime import UTC, date, datetime, time, timedelta
from typing import Any

from sqlalchemy import delete, exists, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from sibylle import clock
from sibylle.api.errors import AppError
from sibylle.config import get_settings
from sibylle.db.models import (
    CatalogItem,
    Membership,
    Organisation,
    OwnedItem,
    WeeklyDeal,
    WheelCoupon,
    WheelSpin,
)
from sibylle.domain.coins import CoinKind
from sibylle.domain.deals import deal_price
from sibylle.domain.ledger import wheel as wheel_laurels
from sibylle.domain.seasons import PARIS
from sibylle.domain.wheel import (
    CHEST,
    CHEST_TOTAL,
    COINS_GAIN,
    COUPON_FALLBACK_COINS,
    COUPONS,
    HEADLINE_GAIN,
    LAUREL_GAIN,
    NO_COUPON,
    ROUND_SPINS,
    SCOOP_COINS,
    SCOOP_ITEM,
    SECTOR_TOTAL,
    SECTORS,
    VOLLEY_SPINS,
    Prize,
    Slice,
    coupon_applies,
    outcome_text,
    parse_outcome,
    prize_at,
    sector_at,
)
from sibylle.realtime import bus
from sibylle.services import coins, deals, ledger

Outcome = tuple[int, Prize | None]

_RANDOM = random.SystemRandom()


def _draw() -> Outcome:
    sector = sector_at(_RANDOM.randrange(SECTOR_TOTAL))
    if SECTORS[sector].slice is not Slice.CHEST:
        return sector, None
    return sector, prize_at(_RANDOM.randrange(CHEST_TOTAL))


# The draw of a spin: a sector, and the chest's prize when it stopped on the chest. The tests put
# known outcomes in its place.
draw: Callable[[], Outcome] = _draw


# The development switch's file: outcomes one a line, the first for the next spin and taken off
# once drawn (`sibylle wheel force`); or, marked `*`, the outcome of every spin until it is cleared
# (`sibylle wheel force --always`, and the switch on the wheel's page).
ALWAYS = "*"


def _force_lines() -> list[str]:
    try:
        text = get_settings().wheel_force_file.read_text(encoding="utf-8")
    except FileNotFoundError:
        return []
    return [line.strip() for line in text.splitlines() if line.strip()]


def _forced() -> Outcome | None:
    """The next outcome of the development switch, taken off its file unless it is for every
    spin; never anywhere but in development."""
    settings = get_settings()
    if settings.environment != "development":
        return None
    lines = _force_lines()
    if not lines:
        return None
    first = lines[0]
    if first.startswith(ALWAYS):
        return parse_outcome(first[len(ALWAYS) :])
    path = settings.wheel_force_file
    if len(lines) > 1:
        path.write_text("\n".join(lines[1:]) + "\n", encoding="utf-8")
    else:
        path.unlink(missing_ok=True)
    return parse_outcome(first)


def _development_only() -> None:
    if get_settings().environment != "development":
        raise AppError("not_found")


def forced_always() -> str | None:
    """In development, the outcome every spin gets (`laurel`, `chest:scoop`…); None for chance."""
    _development_only()
    lines = _force_lines()
    if not lines or not lines[0].startswith(ALWAYS):
        return None
    try:
        return outcome_text(*parse_outcome(lines[0][len(ALWAYS) :]))
    except ValueError, StopIteration:
        return None


def force_always(outcome: str | None) -> None:
    """In development, the outcome of every spin from now on, or chance again (None); the spins
    queued one by one go with it."""
    _development_only()
    path = get_settings().wheel_force_file
    if outcome is None:
        path.unlink(missing_ok=True)
    else:
        path.write_text(f"{ALWAYS}{outcome_text(*parse_outcome(outcome))}\n", encoding="utf-8")


def _today() -> date:
    return clock.now().astimezone(PARIS).date()


def _next_free_at() -> datetime:
    """Tomorrow 00:00 in Paris, when the next free spin comes."""
    return datetime.combine(_today() + timedelta(days=1), time(0), tzinfo=PARIS).astimezone(UTC)


async def _free_used(session: AsyncSession, member_id: uuid.UUID, day: date) -> bool:
    used = await session.scalar(
        select(
            exists().where(
                WheelSpin.membership_id == member_id, WheelSpin.day == day, WheelSpin.free
            )
        )
    )
    return bool(used)


async def summary(session: AsyncSession, member: Membership) -> dict[str, Any]:
    """What la une says of the wheel: the day's free spin still there, and the spins kept."""
    return {
        "free_spin": not await _free_used(session, member.id, _today()),
        "spins": member.wheel_spins,
    }


async def unused_coupons(session: AsyncSession, member_id: uuid.UUID) -> list[WheelCoupon]:
    """The member's coupons not used yet, the oldest first."""
    return list(
        (
            await session.scalars(
                select(WheelCoupon)
                .where(WheelCoupon.membership_id == member_id, WheelCoupon.used_at.is_(None))
                .order_by(WheelCoupon.created_at, WheelCoupon.id)
            )
        ).all()
    )


async def plaques(session: AsyncSession, member_id: uuid.UUID) -> list[dict[str, Any]]:
    """The member's gold plaques: the number of each Scoop in the newsroom, and its day; their
    spin's id names them in the press card's showcase."""
    rows = await session.execute(
        select(WheelSpin.id, WheelSpin.scoop_number, WheelSpin.day)
        .where(WheelSpin.membership_id == member_id, WheelSpin.scoop_number.is_not(None))
        .order_by(WheelSpin.created_at)
    )
    return [{"id": spin_id, "number": number, "day": day} for spin_id, number, day in rows]


async def _draws(
    session: AsyncSession, member: Membership
) -> dict[tuple[str, str | None], tuple[int, int]]:
    """How many times each slice (and each prize of the chest) was drawn in the member's
    newsroom, and how many of those were the member's."""
    rows = await session.execute(
        select(
            WheelSpin.slice,
            WheelSpin.prize,
            func.count(),
            func.count().filter(WheelSpin.membership_id == member.id),
        )
        .where(WheelSpin.org_id == member.org_id)
        .group_by(WheelSpin.slice, WheelSpin.prize)
    )
    return {(slice, prize): (drawn, mine) for slice, prize, drawn, mine in rows}


async def flash_holder(session: AsyncSession, org_id: uuid.UUID) -> dict[str, Any] | None:
    """Who holds the paparazzi flash in the newsroom, if anyone does."""
    row = (
        await session.execute(
            select(Membership.id, Membership.pseudo)
            .join(OwnedItem, OwnedItem.membership_id == Membership.id)
            .join(CatalogItem, CatalogItem.id == OwnedItem.item_id)
            .where(Membership.org_id == org_id, CatalogItem.key == SCOOP_ITEM)
            .order_by(OwnedItem.acquired_at.desc())
            .limit(1)
        )
    ).first()
    return {"member_id": row.id, "pseudo": row.pseudo} if row else None


async def status(session: AsyncSession, member: Membership) -> dict[str, Any]:
    """The wheel as its page shows it: the spins there are, what each sector and the chest's
    prizes weigh and how many times the newsroom drew them, the coupons waiting for a purchase,
    the Wordle wins still to double, the plaques of the Scoop and who holds its flash."""
    draws = await _draws(session, member)

    def counted(won: Slice, prize: Prize | None = None) -> dict[str, int]:
        found = [
            counts
            for (drawn_slice, drawn_prize), counts in draws.items()
            if drawn_slice == won.value and (prize is None or drawn_prize == prize.value)
        ]
        return {
            "drawn": sum(drawn for drawn, _ in found),
            "drawn_mine": sum(mine for _, mine in found),
        }

    return {
        **await summary(session, member),
        "next_free_at": _next_free_at(),
        "wordle_doubles": member.wordle_doubles,
        "sectors": [
            {"slice": sector.slice, "weight": sector.weight, **counted(sector.slice)}
            for sector in SECTORS
        ],
        "chest": [
            {"prize": prize, "weight": weight, **counted(Slice.CHEST, prize)}
            for prize, weight in CHEST
        ],
        "coupons": await unused_coupons(session, member.id),
        "plaques": await plaques(session, member.id),
        "flash_holder": await flash_holder(session, member.org_id),
    }


def offer(
    item: CatalogItem, deal: WeeklyDeal | None, coupons: Sequence[WheelCoupon]
) -> tuple[int | None, WheelCoupon | None]:
    """The item's price for this member: the week's, or a coupon's when one applies and does
    better; the coupons never add to the deal of the week. The coupon is the best one."""
    price = deals.price_of(item, deal)
    if item.price is None or price is None:
        return price, None
    usable = [c for c in coupons if coupon_applies(c.kind, item.kind, item.key)]
    if not usable:
        return price, None
    best = max(usable, key=lambda c: c.discount_pct)
    with_coupon = deal_price(item.price, best.discount_pct)
    return (with_coupon, best) if with_coupon < price else (price, None)


async def _give_coins(session: AsyncSession, member: Membership, amount: int) -> None:
    await coins.append(session, member.id, CoinKind.WHEEL, amount)


async def _coupon(
    session: AsyncSession,
    member: Membership,
    spin: WheelSpin,
    won: Slice | Prize,
    reward: dict[str, Any],
) -> None:
    """A coupon for a kind of object; coins instead when the member already owns that kind
    whole, as nothing would be left to use it on."""
    kind, pct = COUPONS[won]
    owned = select(OwnedItem.item_id).where(OwnedItem.membership_id == member.id)
    left = await session.scalar(
        select(func.count())
        .select_from(CatalogItem)
        .where(
            CatalogItem.active,
            CatalogItem.kind == kind,
            CatalogItem.price.is_not(None),
            CatalogItem.key.not_in(NO_COUPON),
            CatalogItem.id.not_in(owned),
        )
    )
    if not left:
        await _give_coins(session, member, COUPON_FALLBACK_COINS)
        reward.update(coins=COUPON_FALLBACK_COINS, fallback=True)
        return
    coupon = WheelCoupon(
        org_id=member.org_id,
        membership_id=member.id,
        spin_id=spin.id,
        kind=kind,
        discount_pct=pct,
    )
    session.add(coupon)
    await session.flush()
    reward["coupon"] = coupon


async def _next_scoop_number(session: AsyncSession, org_id: uuid.UUID) -> int:
    """The newsroom's next Scoop number; its row stays locked until the spin is written, so that
    two Scoops at once still get two numbers."""
    await session.execute(
        select(Organisation.id).where(Organisation.id == org_id).with_for_update()
    )
    last = await session.scalar(
        select(func.max(WheelSpin.scoop_number)).where(WheelSpin.org_id == org_id)
    )
    return int(last or 0) + 1


async def _scoop(
    session: AsyncSession, member: Membership, spin: WheelSpin, reward: dict[str, Any]
) -> None:
    """The paparazzi flash, which only the Scoop gives, and to one member of the newsroom at a
    time: taken from whoever held it (and off their avatar), kept by a winner who already held
    it. Then coins, and a round on the house: one spin for every active member of the
    newsroom, the winner too."""
    item = await session.scalar(select(CatalogItem).where(CatalogItem.key == SCOOP_ITEM))
    if item is not None:
        others = select(Membership.id).where(
            Membership.org_id == member.org_id, Membership.id != member.id
        )
        await session.execute(
            delete(OwnedItem).where(
                OwnedItem.item_id == item.id, OwnedItem.membership_id.in_(others)
            )
        )
        await session.execute(
            update(Membership)
            .where(
                Membership.org_id == member.org_id,
                Membership.id != member.id,
                Membership.avatar_animation_item_id == item.id,
            )
            .values(avatar_animation_item_id=None)
            .execution_options(synchronize_session=False)
        )
        await session.execute(
            insert(OwnedItem)
            .values(id=uuid.uuid4(), membership_id=member.id, item_id=item.id, source="wheel")
            .on_conflict_do_nothing()
        )
    await _give_coins(session, member, SCOOP_COINS)
    reward["coins"] = SCOOP_COINS
    await session.flush()
    await session.execute(
        update(Membership)
        .where(Membership.org_id == member.org_id, Membership.status == "active")
        .values(wheel_spins=Membership.wheel_spins + ROUND_SPINS)
        .execution_options(synchronize_session=False)
    )
    reward["scoop"] = {"id": spin.id, "number": spin.scoop_number, "day": spin.day}
    reward["round_spins"] = ROUND_SPINS
    await bus.publish(
        session,
        "wheel.scoop",
        {
            "org_id": str(member.org_id),
            "number": spin.scoop_number,
            "member_id": str(member.id),
            "pseudo": member.pseudo,
        },
        topics=[f"org:{member.org_id}"],
    )


async def spin(session: AsyncSession, member: Membership) -> dict[str, Any]:
    """One spin: the day's free one if it is still there, else one of the spins kept, else
    no_spin_left. Drawn, written and given at once."""
    member = await ledger.lock_member(session, member.id)
    day = _today()
    free = not await _free_used(session, member.id, day)
    if not free:
        if member.wheel_spins <= 0:
            raise AppError("no_spin_left")
        member.wheel_spins -= 1
    sector, prize = _forced() or draw()
    won = SECTORS[sector].slice
    record = WheelSpin(
        org_id=member.org_id,
        membership_id=member.id,
        day=day,
        free=free,
        sector=sector,
        slice=won.value,
        prize=prize.value if prize else None,
    )
    if prize is Prize.SCOOP:
        record.scoop_number = await _next_scoop_number(session, member.org_id)
    session.add(record)
    await session.flush()

    reward: dict[str, Any] = {"laurels": 0, "coins": 0, "spins": 0}
    reason = f"wheel:{record.id}"
    if won is Slice.LAUREL or won is Slice.HEADLINE:
        gain = LAUREL_GAIN if won is Slice.LAUREL else HEADLINE_GAIN
        await ledger.append(session, member.id, wheel_laurels(gain), reason=reason)
        reward["laurels"] = gain
    elif won is Slice.RESPIN:
        member.wheel_spins += 1
        reward["spins"] = 1
    elif won is Slice.WORDLE_DOUBLE:
        member.wordle_doubles += 1
        reward["wordle_double"] = True
    elif won is Slice.COINS:
        await _give_coins(session, member, COINS_GAIN)
        reward["coins"] = COINS_GAIN
    elif won is Slice.COLOR_COUPON:
        await _coupon(session, member, record, won, reward)
    elif prize is Prize.VOLLEY:
        member.wheel_spins += VOLLEY_SPINS
        reward["spins"] = VOLLEY_SPINS
    elif prize is Prize.FRAME_COUPON or prize is Prize.ANIMATION_COUPON:
        await _coupon(session, member, record, prize, reward)
    elif prize is Prize.SCOOP:
        await _scoop(session, member, record, reward)
    await session.flush()
    # The round on the house moved the counters behind the member's back.
    member = await ledger.lock_member(session, member.id)
    return {
        "sector": sector,
        "slice": won,
        "prize": prize,
        "reward": reward,
        "status": await status(session, member),
    }
