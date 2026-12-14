"""Pixel mystère (research.md J4): a round from its day to 08:00 seven days later, the next one
at 12:00, the rule of the half, the pixels and the gain that run to the drawing's end, and
what the drawing pays its author."""

import random
from datetime import UTC, datetime, timedelta
from itertools import pairwise

import pytest

from sibylle.domain.minigames import (
    HIDDEN,
    PIXEL_AUTHOR_BONUS,
    PIXEL_AUTHOR_SHARE_MAX,
    PIXEL_GUESSES_PER_DAY,
    drawing_end,
    letter_count,
    masked,
    more_than_half,
    next_start,
    normalize_word,
    order_indices,
    pixel_author_share,
    pixel_gain,
    reveal_order,
    revealed_at,
    round_end,
    rush_end,
    rushed,
    word_shape,
)
from sibylle.domain.seasons import PARIS

pytestmark = pytest.mark.unit


def paris(day: int, hour: int, minute: int = 0, month: int = 11) -> datetime:
    return datetime(2026, month, day, hour, minute, tzinfo=PARIS)


# Monday 2 November 2026 at 12:00, and the end of its round, the next Monday at 08:00.
MONDAY_NOON = paris(2, 12)
MONDAY_END = paris(9, 8)


def test_the_reveal_order_is_drawn_once_over_every_pixel() -> None:
    for size in (16, 32):
        order = order_indices(reveal_order(size, random.Random(1)))
        assert sorted(order) == list(range(size * size))
    assert reveal_order(16, random.Random(1)) != reveal_order(16, random.Random(2))


def test_hidden_pixels_stay_hidden() -> None:
    drawing = bytes(range(16)) * 16
    order = reveal_order(16, random.Random(3))
    shown = masked(drawing, order, 37)
    first = set(order_indices(order)[:37])
    assert [i for i, value in enumerate(shown) if value != HIDDEN] == sorted(first)
    assert all(shown[i] == drawing[i] for i in first)
    assert masked(drawing, order, 256) == drawing


@pytest.mark.parametrize(
    ("guess", "word"),
    [
        ("cafe", "Café"),
        ("  CAFÉ ", "café"),
        ("tour   eiffel", "Tour Eiffel"),
        ("Éléphant", "elephant"),
    ],
)
def test_case_accents_and_extra_spaces_do_not_count(guess: str, word: str) -> None:
    assert normalize_word(guess) == normalize_word(word)


def test_letters_are_counted_without_spaces_or_signs() -> None:
    assert letter_count("Tour Eiffel") == 10
    assert letter_count("aujourd'hui") == 10
    assert letter_count("porte-monnaie") == 12


def test_the_shape_counts_the_spaces_hyphens_and_apostrophes() -> None:
    assert word_shape("Café") == {"letters": 4, "spaces": 0, "hyphens": 0, "apostrophes": 0}
    assert word_shape("la réunion") == {"letters": 9, "spaces": 1, "hyphens": 0, "apostrophes": 0}
    assert word_shape("c'est-à-dire") == {
        "letters": 9,
        "spaces": 0,
        "hyphens": 2,
        "apostrophes": 1,
    }
    # A curly apostrophe, as phones type it, is an apostrophe too.
    assert word_shape("l’arc-en-ciel d'Iris") == {
        "letters": 15,
        "spaces": 1,
        "hyphens": 2,
        "apostrophes": 2,
    }


def test_a_round_ends_at_8_on_the_seventh_day() -> None:
    assert round_end(MONDAY_NOON) == MONDAY_END
    # Posted on a Wednesday at 15:00 while none was in play, it starts at once.
    assert round_end(paris(4, 15)) == paris(11, 8)
    # The day counts, not the hour: started at midnight, or just before 08:00.
    assert round_end(paris(9, 0)) == paris(16, 8)
    assert round_end(paris(9, 7, 59)) == paris(16, 8)
    # The day in Paris: 23:30 UTC on Sunday 8 is already Monday 9 there.
    assert round_end(datetime(2026, 11, 8, 23, 30, tzinfo=UTC)) == paris(16, 8)
    # 08:00 on the clock across the change to winter time (Sunday 25 October).
    assert round_end(paris(21, 12, month=10)) == paris(28, 8, month=10)


def test_the_next_drawing_starts_at_noon_at_least_4_hours_after() -> None:
    # A round run to its end at 08:00: the whole drawing stays up 4 hours, then the next one.
    assert next_start(MONDAY_END) == paris(9, 12)
    # Ended at another hour (everyone found, the planning stopped it): the first 12:00 at least
    # 4 hours later.
    assert next_start(paris(4, 10)) == paris(5, 12)
    assert next_start(paris(4, 7, 59)) == paris(4, 12)
    assert next_start(paris(4, 8, 1)) == paris(5, 12)
    assert next_start(paris(4, 23)) == paris(5, 12)
    # Stopped on the Monday 00:00 of a week without Pixel mystère.
    assert next_start(paris(9, 0)) == paris(9, 12)


def test_more_than_half_of_the_players_is_the_rule_of_the_half() -> None:
    assert [more_than_half(found, 4) for found in range(5)] == [False, False, False, True, True]
    assert (more_than_half(1, 3), more_than_half(2, 3)) == (False, True)
    assert (more_than_half(1, 1), more_than_half(0, 0)) == (True, False)


def test_the_rule_of_the_half_ends_at_the_first_8_at_least_a_day_later() -> None:
    # Crossed on Tuesday at 15:00: Wednesday 08:00 comes too soon, so Thursday 08:00.
    tuesday = rush_end(paris(3, 15))
    assert tuesday == paris(5, 8)
    assert drawing_end(MONDAY_END, tuesday) == tuesday
    assert rushed(MONDAY_END, tuesday, tuesday)
    # On Wednesday at 07:00: Thursday 08:00, 25 hours on; at 08:00, exactly a day on.
    assert rush_end(paris(4, 7)) == paris(5, 8)
    assert rush_end(paris(4, 8)) == paris(5, 8)
    # On Sunday at 10:00 of a round ending on Monday at 08:00: the rule's end (Tuesday) comes
    # later, so Monday 08:00 stays, and nothing was brought forward.
    sunday = rush_end(paris(8, 10))
    assert sunday == paris(10, 8)
    assert drawing_end(MONDAY_END, sunday) == MONDAY_END
    assert not rushed(MONDAY_END, sunday, MONDAY_END)
    assert not rushed(MONDAY_END, None, MONDAY_END)


def test_a_week_without_pixel_ends_the_drawing_on_its_monday() -> None:
    assert drawing_end(paris(11, 8), monday_off=paris(9, 0)) == paris(9, 0)
    # Whichever comes first: the rule of the half before that Monday, or the Monday.
    assert drawing_end(paris(11, 8), paris(6, 8), paris(9, 0)) == paris(6, 8)
    assert drawing_end(paris(11, 8), paris(10, 8), paris(9, 0)) == paris(9, 0)
    # Brought forward by the planning, not by the rule: the countdown stays as it is.
    assert not rushed(paris(11, 8), paris(10, 8), paris(9, 0))


def test_pixels_run_in_a_line_from_the_opening_to_the_end() -> None:
    span = MONDAY_END - MONDAY_NOON

    def shown(at: datetime, total: int = 256) -> int:
        return revealed_at(total, MONDAY_NOON, 0, MONDAY_END, at)

    assert (shown(MONDAY_NOON), shown(MONDAY_NOON + span / 2), shown(MONDAY_END)) == (0, 128, 256)
    assert shown(MONDAY_NOON + span / 2, 1024) == 512
    # Rounded up: one at once, and the last one a 256th of the round before its end; never more
    # than the drawing, nor fewer than none.
    assert shown(MONDAY_NOON + timedelta(seconds=1)) == 1
    assert shown(MONDAY_END - span / 256) == 255
    assert shown(MONDAY_END + timedelta(days=3)) == 256
    assert shown(MONDAY_NOON - timedelta(hours=1)) == 0


def test_pixels_and_delays_follow_the_clock_not_the_hour_on_it() -> None:
    # Across the change to winter time (Sunday 25 October), Saturday 10:00 to Sunday 10:00 is 25
    # hours, of the 167 to Saturday 31 at 08:00: 256 × 25 / 167 = 38.3.
    saturday = paris(24, 10, month=10)
    end = round_end(saturday)
    assert end == paris(31, 8, month=10)
    assert revealed_at(256, saturday, 0, end, paris(25, 10, month=10)) == 39
    # 24 hours of real time: that Sunday has 25 hours, so a day after Saturday 08:30 is 07:30 on
    # Sunday's clock, and that day's 08:00 is the first one at least 24 hours on.
    assert rush_end(paris(24, 8, 30, month=10)) == paris(25, 8, month=10)


def test_a_new_end_changes_the_pace_never_the_pixels_shown() -> None:
    # More than half found on Tuesday at 15:00: the end comes forward to Thursday 08:00, and the
    # pixels go on from those showing then.
    crossed = paris(3, 15)
    before = revealed_at(256, MONDAY_NOON, 0, MONDAY_END, crossed)
    sooner = drawing_end(MONDAY_END, rush_end(crossed))
    assert before == 43 and sooner == paris(5, 8)

    def faster(at: datetime) -> int:
        return revealed_at(256, crossed, before, sooner, at)

    assert faster(crossed) == before
    counts = [faster(crossed + (sooner - crossed) * i / 100) for i in range(101)]
    assert counts == sorted(counts) and counts[0] == before and counts[-1] == 256
    assert faster(paris(4, 15)) > revealed_at(256, MONDAY_NOON, 0, MONDAY_END, paris(4, 15))
    # All of them on the dot at the new end, which is when the gain falls to 3.
    assert faster(sooner) == 256 and pixel_gain(faster(sooner), 256) == 3

    # Later on, a later end (a week without Pixel mystère put back): slower, never fewer.
    moved = paris(4, 9)
    now_shown = faster(moved)
    slower = [
        revealed_at(256, moved, now_shown, MONDAY_END, moved + timedelta(hours=h))
        for h in range(0, 120)
    ]
    assert slower[0] == now_shown and slower == sorted(slower)
    assert revealed_at(256, moved, now_shown, MONDAY_END, MONDAY_END) == 256


def test_the_gain_follows_the_pixels_from_fifty_to_three_whatever_the_rank() -> None:
    assert (pixel_gain(0, 256), pixel_gain(0, 1024)) == (50, 50)
    assert pixel_gain(128, 256) == 26  # 26.5 laurels: the half goes to the finder's loss
    assert pixel_gain(37, 256) == 43  # 50 - 6.8
    assert (pixel_gain(256, 256), pixel_gain(1024, 1024)) == (3, 3)
    # Never above 50 nor below 3, and falling as the pixels show.
    assert (pixel_gain(-1, 256), pixel_gain(300, 256)) == (50, 3)
    gains = [pixel_gain(shown, 256) for shown in range(257)]
    assert gains == sorted(gains, reverse=True)
    assert PIXEL_GUESSES_PER_DAY == 3


def test_the_author_s_share_follows_the_part_of_the_players_who_found() -> None:
    assert (PIXEL_AUTHOR_BONUS, PIXEL_AUTHOR_SHARE_MAX) == (25, 25)
    # Half of 50 players: 12.5, rounded up to the author's gain; 38 with the bonus.
    assert pixel_author_share(25, 50) == 13
    assert PIXEL_AUTHOR_BONUS + pixel_author_share(25, 50) == 38
    # 4 players: 7, 13, 19 and 25 after each find, so 7, 6, 6 and 6 paid at each.
    owed = [pixel_author_share(found, 4) for found in range(5)]
    assert owed == [0, 7, 13, 19, 25]
    assert [b - a for a, b in pairwise(owed)] == [7, 6, 6, 6]
    assert [pixel_author_share(found, 3) for found in range(4)] == [0, 9, 17, 25]
    assert pixel_author_share(1, 1) == 25


def test_the_author_s_share_is_at_most_25_and_nothing_without_players() -> None:
    assert pixel_author_share(50, 50) == pixel_author_share(1000, 1000) == 25
    assert pixel_author_share(6, 4) == 25  # never above 25, whatever the counts
    assert pixel_author_share(1, 1000) == 1  # a single find of many is paid
    assert pixel_author_share(0, 0) == pixel_author_share(3, 0) == 0
    assert pixel_author_share(0, 12) == pixel_author_share(-1, 12) == 0
    # Growing with each find, never above the most.
    shares = [pixel_author_share(found, 37) for found in range(38)]
    assert shares == sorted(shares) and shares[-1] == 25
