"""La roue de la fortune: one free spin a day (Paris), and spins kept for later, won on the wheel
or given by a Scoop. The server draws; the wheel and the chest only show what it drew.

The wheel has one sector per slice, each as wide as its chance (per mille): every spin wins
something, a laurel half of the time, and the chest opens on one of four prizes, the Scoop among
them (3.2 % × 1/16 = 0.2 % a spin).
"""

from dataclasses import dataclass
from enum import StrEnum


class Slice(StrEnum):
    LAUREL = "laurel"  # « Brève »: +1 laurel
    RESPIN = "respin"  # « Deuxième édition »: one more spin
    WORDLE_DOUBLE = "wordle_double"  # the next Wordle won pays twice its tries' laurels
    HEADLINE = "headline"  # « Manchette »: +10 laurels
    COINS = "coins"  # « Pige »: +100 coins
    COLOR_COUPON = "color_coupon"  # −50 % on a colour
    CHEST = "chest"


class Prize(StrEnum):
    """What the chest holds."""

    VOLLEY = "volley"  # « Rafale »: ten spins
    FRAME_COUPON = "frame_coupon"  # −30 % on a frame, the gold one aside
    ANIMATION_COUPON = "animation_coupon"  # −40 % on an animation
    SCOOP = "scoop"


@dataclass(frozen=True)
class Sector:
    slice: Slice
    weight: int  # per mille


# Clockwise from the pointer, as the wheel draws them: each slice in one piece, from the widest;
# the chest ends just before the pointer.
SECTORS: tuple[Sector, ...] = (
    Sector(Slice.LAUREL, 500),
    Sector(Slice.RESPIN, 200),
    Sector(Slice.WORDLE_DOUBLE, 100),
    Sector(Slice.HEADLINE, 68),
    Sector(Slice.COINS, 60),
    Sector(Slice.COLOR_COUPON, 40),
    Sector(Slice.CHEST, 32),
)
SECTOR_TOTAL = sum(sector.weight for sector in SECTORS)

CHEST: tuple[tuple[Prize, int], ...] = (
    (Prize.VOLLEY, 5),
    (Prize.FRAME_COUPON, 5),
    (Prize.ANIMATION_COUPON, 5),
    (Prize.SCOOP, 1),
)
CHEST_TOTAL = sum(weight for _, weight in CHEST)

LAUREL_GAIN = 1
HEADLINE_GAIN = 10
COINS_GAIN = 100
VOLLEY_SPINS = 10
# Given to every active member of the newsroom when one of them finds the Scoop.
ROUND_SPINS = 1

# The coupons: the kind of object, and the share off.
COUPONS: dict[Slice | Prize, tuple[str, int]] = {
    Slice.COLOR_COUPON: ("color", 50),
    Prize.FRAME_COUPON: ("frame", 30),
    Prize.ANIMATION_COUPON: ("animation", 40),
}
# Objects no coupon applies to.
NO_COUPON = frozenset({"frame-gold"})
# A coupon for a kind the member already owns whole turns into coins.
COUPON_FALLBACK_COINS = 100

# What the Scoop gives besides its plaque: an animation that is never sold, and coins.
SCOOP_ITEM = "animation-paparazzi"
SCOOP_COINS = 2000


def sector_at(roll: int) -> int:
    """The sector a roll in [0, SECTOR_TOTAL) falls on."""
    if not 0 <= roll < SECTOR_TOTAL:
        raise ValueError(f"roll out of range: {roll}")
    for index, sector in enumerate(SECTORS):
        if roll < sector.weight:
            return index
        roll -= sector.weight
    raise AssertionError("unreachable")


def prize_at(roll: int) -> Prize:
    """The chest's prize for a roll in [0, CHEST_TOTAL)."""
    if not 0 <= roll < CHEST_TOTAL:
        raise ValueError(f"roll out of range: {roll}")
    for prize, weight in CHEST:
        if roll < weight:
            return prize
        roll -= weight
    raise AssertionError("unreachable")


def coupon_applies(kind: str, item_kind: str, item_key: str) -> bool:
    return kind == item_kind and item_key not in NO_COUPON


def parse_outcome(text: str) -> tuple[int, Prize | None]:
    """A forced outcome of the development switch: a slice (`laurel`), `chest:<prize>`, or a
    sector's number."""
    name, _, prize = text.strip().partition(":")
    if name.isdigit():
        index = int(name)
        if not 0 <= index < len(SECTORS):
            raise ValueError(f"no sector {index}")
    else:
        index = next(i for i, sector in enumerate(SECTORS) if sector.slice == Slice(name))
    if SECTORS[index].slice is Slice.CHEST:
        return index, Prize(prize) if prize else Prize.VOLLEY
    if prize:
        raise ValueError(f"only the chest has a prize: {text!r}")
    return index, None


def outcome_text(index: int, prize: Prize | None) -> str:
    """An outcome as the development switch writes it: `laurel`, `chest:scoop`…"""
    name = SECTORS[index].slice.value
    return f"{name}:{prize.value}" if prize else name
