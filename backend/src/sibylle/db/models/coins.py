import uuid
from datetime import date, datetime

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    ForeignKey,
    Identity,
    Index,
    SmallInteger,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from sibylle import clock
from sibylle.db.base import Base
from sibylle.domain.coins import CoinKind

_KINDS = ", ".join(f"'{kind.value}'" for kind in CoinKind)


class CoinEntry(Base):
    """One movement of coins: Monday's conversion, a season's end, a purchase, la roue, or what a
    bet brings once its season is closed. Append-only, like the ledger."""

    __tablename__ = "coin_entries"
    __table_args__ = (
        CheckConstraint(f"kind IN ({_KINDS})", name="kind"),
        CheckConstraint("(kind = 'weekly') = (week_start IS NOT NULL)", name="week_start"),
        CheckConstraint("kind <> 'weekly' OR amount >= 0", name="weekly_amount"),
        CheckConstraint("(kind = 'season') = (season_id IS NOT NULL)", name="season_id"),
        CheckConstraint("kind <> 'season' OR amount >= 0", name="season_amount"),
        CheckConstraint(
            "(kind IN ('prono', 'reversal')) = (settlement_id IS NOT NULL)", name="settlement"
        ),
        # One conversion per member and per week, even when the worker runs twice.
        UniqueConstraint("membership_id", "week_start"),
        # One conversion per member and per season's end.
        UniqueConstraint("membership_id", "season_id"),
        Index("ix_coin_entries_membership_id_id", "membership_id", "id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organisations.id"))
    membership_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("memberships.id"))
    kind: Mapped[str] = mapped_column(Text)
    # Effect on the member's coins.
    amount: Mapped[int]
    # The Monday of a conversion, and the gold laurels it converted (a season's end's too).
    week_start: Mapped[date | None]
    gold: Mapped[int | None]
    # The season whose end converted the gold laurels.
    season_id: Mapped[int | None] = mapped_column(SmallInteger, ForeignKey("seasons.id"))
    # The catalog item of a purchase.
    item_key: Mapped[str | None] = mapped_column(Text)
    # A bet of a closed season (`prono`, or its `reversal`): the settlement that wrote it, and
    # the laurel movement it stands for (base_gain, early_bird, pot_share, refund).
    prono_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("pronos.id"))
    bet_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("bets.id"))
    settlement_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("settlements.id"), index=True
    )
    laurel_kind: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())


class WeeklyDeal(Base):
    """A newsroom's deal of the week (research.md J10): one colour of the catalog at a share off,
    drawn at random on the week's first look at the collection, then kept."""

    __tablename__ = "weekly_deals"
    __table_args__ = (
        CheckConstraint("extract(isodow FROM week_start) = 1", name="monday"),
        CheckConstraint("discount_pct IN (20, 30, 40, 50)", name="discount_pct"),
    )

    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organisations.id"), primary_key=True)
    # The Monday of the week, in Paris.
    week_start: Mapped[date] = mapped_column(primary_key=True)
    item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("catalog_items.id"))
    discount_pct: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())
