from itertools import groupby

import pytest
from sqlalchemy import select

from sibylle.db.models import (
    Bet,
    CoinEntry,
    LedgerEntry,
    Membership,
    Organisation,
    Prono,
    Trophy,
)
from sibylle.db.session import transaction
from sibylle.seed import LAST_SEASON_QUESTION, ORG_TITLE, seed_demo
from sibylle.services.ledger import check_caches

pytestmark = pytest.mark.integration


async def test_the_demo_has_a_prono_in_every_state(db: None) -> None:
    await seed_demo()
    await seed_demo()  # twice: nothing is duplicated
    async with transaction() as session:
        org = await session.scalar(select(Organisation).where(Organisation.title == ORG_TITLE))
        assert org is not None
        rows = await session.execute(
            select(Prono.state, Prono.relaunch_count).where(Prono.org_id == org.id)
        )
        states = sorted((state, relaunched) for state, relaunched in rows)
        assert states == [
            ("cancelled", 0),
            ("closed", 0),
            ("open", 0),
            ("open", 0),
            ("open", 0),
            ("open", 0),
            ("open", 1),
            ("resolved", 0),
        ]
        assert await check_caches(session, org.id) == []
        # Founded in the previous season, now closed: the prono published then is still open, its
        # bets of then pay in coins, those placed since in laurels.
        bets_on_it = (
            await session.execute(
                select(Membership.pseudo, Bet.in_coins)
                .join(Bet, Bet.membership_id == Membership.id)
                .join(Prono, Prono.id == Bet.prono_id)
                .where(Prono.question == LAST_SEASON_QUESTION)
            )
        ).all()
        assert dict(bets_on_it) == {"Inès": True, "Cami": True, "Léo": False, "Manon": False}
        trophies = (
            await session.execute(
                select(Membership.pseudo, Trophy.score)
                .join(Trophy, Trophy.membership_id == Membership.id)
                .where(Membership.org_id == org.id)
            )
        ).all()
        # Their stakes still in play count as given back: both end on the starting balance.
        assert dict(trophies) == {"Inès": org.starting_balance, "Cami": org.starting_balance}
        # Back to the starting balance for the new season: their stakes, which now pay in coins.
        resets = await session.execute(
            select(Membership.pseudo, LedgerEntry.amount)
            .join(LedgerEntry, LedgerEntry.membership_id == Membership.id)
            .where(Membership.org_id == org.id, LedgerEntry.kind == "season_reset")
        )
        assert dict(resets.all()) == {"Inès": 10, "Cami": 15}
        # The end of the previous season and this week's conversion, once each: every member's
        # coins are their gold laurels of then and of now.
        conversions = (
            await session.execute(
                select(
                    Membership.id,
                    Membership.coins,
                    CoinEntry.kind,
                    CoinEntry.amount,
                    CoinEntry.gold,
                )
                .join(CoinEntry, CoinEntry.membership_id == Membership.id)
                .where(Membership.org_id == org.id)
                .order_by(Membership.id, CoinEntry.kind)
            )
        ).all()
        assert len(conversions) == 10
        assert all(amount == max(gold, 0) for _, _, _, amount, gold in conversions)
        for _, entries in groupby(conversions, key=lambda row: row[0]):
            rows = list(entries)
            assert [kind for _, _, kind, _, _ in rows] == ["season", "weekly"]
            assert rows[0][1] == sum(amount for _, _, _, amount, _ in rows)
