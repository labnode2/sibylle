"""Coins (research.md J6): laurels are for staking and ranking, coins for buying in the collection.
La roue de la fortune gives some too (domain/wheel.py), and so does a bet settled after its season
closed: its laurels no longer move, what it brings comes in coins (services/seasons.py).

Every Monday at 00:00 (Paris), a member's gold laurels become as many coins, and the laurels stay.
At the end of a season too, the gold laurels engraved on the trophy become as many coins, before
everyone starts the next season from the starting balance.
Gold laurels are the balance plus the stakes still in play, the green laurels being the balance.
"""

from enum import StrEnum


class CoinKind(StrEnum):
    WEEKLY = "weekly"
    PURCHASE = "purchase"
    WHEEL = "wheel"
    # What a bet brings once the newsroom closed its season (a gain, a stake given back), and
    # what a later correction takes back.
    PRONO = "prono"
    REVERSAL = "reversal"
    # The gold laurels of a season's end, once the newsroom closed it.
    SEASON = "season"


def gold(balance: int, in_play: int) -> int:
    """Gold laurels: what the member can stake, plus what they staked on pronos not settled yet
    (in the current season: a bet of a closed season stakes no laurels any more)."""
    return balance + in_play


def weekly_amount(gold: int) -> int:
    """The coins of Monday's conversion: one per gold laurel, none below zero."""
    return max(gold, 0)


def season_amount(gold: int) -> int:
    """The coins of a season's end: like Monday's, one per gold laurel, none below zero."""
    return weekly_amount(gold)
