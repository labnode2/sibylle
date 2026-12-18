import uuid
from datetime import date, datetime

from sqlalchemy import CheckConstraint, ForeignKey, Index, SmallInteger, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from sibylle import clock
from sibylle.db.base import Base, new_id
from sibylle.domain.wheel import COUPONS, Prize, Slice

_SLICES = ", ".join(f"'{value.value}'" for value in Slice)
_PRIZES = ", ".join(f"'{value.value}'" for value in Prize)
_COUPON_KINDS = ", ".join(sorted({f"'{kind}'" for kind, _ in COUPONS.values()}))


class WheelSpin(Base):
    """A spin of la roue de la fortune (domain/wheel.py): the sector it stopped on, and the
    chest's prize when it stopped on the chest. A Scoop is numbered in its newsroom: that number
    and the spin's day make the member's gold plaque."""

    __tablename__ = "wheel_spins"
    __table_args__ = (
        CheckConstraint(f"slice IN ({_SLICES})", name="slice"),
        CheckConstraint(f"prize IN ({_PRIZES})", name="prize"),
        CheckConstraint("(slice = 'chest') = (prize IS NOT NULL)", name="chest_prize"),
        CheckConstraint("(prize = 'scoop') = (scoop_number IS NOT NULL)", name="scoop_number"),
        # One free spin a day per member; the spins kept for later have no such limit.
        Index(
            "uq_wheel_spins_membership_id_day_free",
            "membership_id",
            "day",
            unique=True,
            postgresql_where=text("free"),
        ),
        Index(
            "uq_wheel_spins_org_id_scoop_number",
            "org_id",
            "scoop_number",
            unique=True,
            postgresql_where=text("scoop_number IS NOT NULL"),
        ),
        Index("ix_wheel_spins_membership_id_created_at", "membership_id", "created_at"),
        # How many times each prize was drawn in the newsroom (the wheel's page).
        Index("ix_wheel_spins_org_id_slice_prize", "org_id", "slice", "prize"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organisations.id"))
    membership_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("memberships.id"))
    # The day (Paris) of the spin, and whether it was that day's free one.
    day: Mapped[date]
    free: Mapped[bool]
    sector: Mapped[int] = mapped_column(SmallInteger)
    slice: Mapped[str] = mapped_column(Text)
    prize: Mapped[str | None] = mapped_column(Text)
    scoop_number: Mapped[int | None]
    created_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())


class WheelCoupon(Base):
    """A share off one object of a kind, won on the wheel: kept until a purchase uses it, when
    it beats the deal of the week."""

    __tablename__ = "wheel_coupons"
    __table_args__ = (
        CheckConstraint(f"kind IN ({_COUPON_KINDS})", name="kind"),
        CheckConstraint("discount_pct BETWEEN 1 AND 99", name="discount_pct"),
        CheckConstraint("(used_at IS NULL) = (used_item_id IS NULL)", name="used"),
        Index(
            "ix_wheel_coupons_membership_id_unused",
            "membership_id",
            postgresql_where=text("used_at IS NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organisations.id"))
    membership_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("memberships.id"))
    spin_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("wheel_spins.id"))
    kind: Mapped[str] = mapped_column(Text)
    discount_pct: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())
    used_at: Mapped[datetime | None]
    used_item_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("catalog_items.id"))
