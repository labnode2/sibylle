"""Rules of the mini-games: the ball's race (research.md J3 and R19), Pixel mystère (J4) and
Wordle, with its chain of wins and its ranking of the day."""

import hashlib
import random
import re
import secrets
import unicodedata
import uuid
from collections import Counter
from collections.abc import Callable, Container, Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Literal

from sibylle.domain.seasons import PARIS, week_bounds, week_start
from sibylle.domain.streaks import SHOWN_FROM
from sibylle.domain.wordle_words import ANSWERS, WordLists

RUNNER_ATTEMPTS = 5
# A run open longer than this can no longer be finished.
RUN_MAX = timedelta(minutes=30)
# The first three of the week, then every other player.
RUNNER_GAINS = (10, 7, 5)
RUNNER_OTHER_GAIN = 2

# The score of the game in the browser (frontend/src/features/games/runner/engine.ts): one point
# per 10 pixels run, at a speed that starts at 300 pixels a second and never passes 900. So never
# more than 90 points a second, give or take the last frame.
MAX_POINTS_PER_SECOND = 90
SCORE_SLACK = 10


@dataclass(frozen=True)
class RunResult:
    member_id: uuid.UUID
    score: int
    finished_at: datetime


def max_score(duration_ms: int) -> int:
    return duration_ms * MAX_POINTS_PER_SECOND // 1000 + SCORE_SLACK


def plausible(score: int, duration_ms: int) -> bool:
    """A score the game could give in that time, for a run of 30 minutes at most."""
    longest = int(RUN_MAX.total_seconds() * 1000)
    return 0 <= duration_ms <= longest and 0 <= score <= max_score(duration_ms)


def rank_runner(runs: Iterable[RunResult]) -> list[RunResult]:
    """Each player's best run, best first; on a tie, the older run goes first."""
    best: dict[uuid.UUID, RunResult] = {}
    for run in runs:
        kept = best.get(run.member_id)
        if kept is None or (run.score, -run.finished_at.timestamp()) > (
            kept.score,
            -kept.finished_at.timestamp(),
        ):
            best[run.member_id] = run
    return sorted(best.values(), key=lambda r: (-r.score, r.finished_at))


def runner_gains(ranked: list[RunResult]) -> list[tuple[uuid.UUID, int]]:
    return [
        (run.member_id, RUNNER_GAINS[i] if i < len(RUNNER_GAINS) else RUNNER_OTHER_GAIN)
        for i, run in enumerate(ranked)
    ]


def week_to_pay(now: datetime) -> date:
    """The last week whose runs are all over: the one before this week once Monday's first 30
    minutes are past (a run started on Sunday evening may still finish), else the one before."""
    monday, _ = week_bounds(now)
    weeks_back = 1 if now >= monday + RUN_MAX else 2
    return week_start(now) - timedelta(days=7 * weeks_back)


# Pixel mystère

PIXEL_GUESSES_PER_DAY = 3
# A drawing that starts on a day ends at 08:00 (Paris) seven days later, the end of its round:
# started on a Monday at 12:00, it ends on the next Monday at 08:00.
PIXEL_ROUND_DAYS = 7
PIXEL_END_HOUR = 8
# The next drawing starts at the first 12:00 (Paris) at least 4 hours after the last one ended,
# which stays up whole until then: at 12:00 the same day after an end at 08:00. A drawing found
# by everyone ends at once, but the next one waits as if it had not: from the end it had then.
PIXEL_START_HOUR = 12
PIXEL_REST = timedelta(hours=4)
# The rule of the half: once more than half of the players found the word, the drawing ends at
# the first 08:00 at least 24 hours later, if that comes before its end.
PIXEL_RUSH_NOTICE = timedelta(hours=24)
# What finding the word pays follows the pixels shown, whatever the rank: 50 laurels with none,
# falling in a line to 3 with all of them.
PIXEL_START_GAIN = 50
PIXEL_END_GAIN = 3
# What a drawing pays its author: once when it goes live, then a share of at most 25 laurels
# by the part of its players who find the word (`pixel_author_share`).
PIXEL_AUTHOR_BONUS = 25
PIXEL_AUTHOR_SHARE_MAX = 25
# The value of a pixel not shown yet, in the drawing sent to the players.
HIDDEN = 255
WORD = re.compile(r"^[^\W\d_]+(?:[ '’-][^\W\d_]+)*$")
WORD_MAX = 24
# The words of a drawing, the main one included.
WORDS_MAX = 5


def normalize_word(text: str) -> str:
    """Lower case, no accents, single spaces: « Tour  Eiffel » and « tour eiffel » match."""
    stripped = "".join(
        c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c)
    )
    return " ".join(stripped.casefold().split())


def valid_word(text: str) -> bool:
    """Letters, possibly in several words joined by spaces, hyphens or apostrophes."""
    word = " ".join(text.split())
    return 2 <= letter_count(word) and len(word) <= WORD_MAX and bool(WORD.match(word))


def letter_count(word: str) -> int:
    return sum(1 for c in word if c.isalpha())


def word_shape(word: str) -> dict[str, int]:
    """What the players are told of the word to find: its letters, and the spaces, hyphens and
    apostrophes (straight or curly) that join its words, « la réunion » 9 letters and 1 space."""
    return {
        "letters": letter_count(word),
        "spaces": word.count(" "),
        "hyphens": word.count("-"),
        "apostrophes": word.count("'") + word.count("’"),
    }


def reveal_order(size: int, rng: random.Random | None = None) -> bytes:
    """Every pixel of the drawing in a random order, two bytes each."""
    order = list(range(size * size))
    (rng or random.SystemRandom()).shuffle(order)
    return b"".join(i.to_bytes(2, "big") for i in order)


def order_indices(order: bytes) -> list[int]:
    return [int.from_bytes(order[i : i + 2], "big") for i in range(0, len(order), 2)]


def _micros(delta: timedelta) -> int:
    return delta // timedelta(microseconds=1)


def _after(instant: datetime, delta: timedelta) -> datetime:
    """`delta` of real time after `instant`: Python adds to the hour on the clock of a Paris
    time, which a change of summer time would put an hour off."""
    return instant.astimezone(UTC) + delta


def _paris_at(day: date, hour: int) -> datetime:
    return datetime(day.year, day.month, day.day, hour, tzinfo=PARIS)


def first_at(hour: int, earliest: datetime) -> datetime:
    """The first `hour`:00 (Paris) at `earliest` or after it."""
    at = _paris_at(earliest.astimezone(PARIS).date(), hour)
    return at if at >= earliest else _paris_at(at.date() + timedelta(days=1), hour)


def round_end(started_at: datetime) -> datetime:
    """The end of a drawing's round: 08:00 (Paris) seven days after the day it started."""
    day = started_at.astimezone(PARIS).date() + timedelta(days=PIXEL_ROUND_DAYS)
    return _paris_at(day, PIXEL_END_HOUR)


def next_start(ended_at: datetime) -> datetime:
    """When the next drawing starts: the first 12:00 (Paris) at least 4 hours after the last one
    ended, at the end of its round or stopped by the planning. For a drawing found by everyone,
    `ended_at` is the end it had then (`drawing_end`, the rule of the half applied), not the
    moment it was found: a newsroom that finds fast does not get a drawing a day."""
    return first_at(PIXEL_START_HOUR, _after(ended_at, PIXEL_REST))


def more_than_half(finders: int, players: int) -> bool:
    """The rule of the half: strictly more than half of the players found the word."""
    return finders * 2 > players


def rush_end(crossed_at: datetime) -> datetime:
    """The end the rule of the half sets: the first 08:00 (Paris) at least 24 hours after more
    than half of the players found."""
    return first_at(PIXEL_END_HOUR, _after(crossed_at, PIXEL_RUSH_NOTICE))


def drawing_end(
    round_ends_at: datetime,
    rush_ends_at: datetime | None = None,
    monday_off: datetime | None = None,
) -> datetime:
    """A drawing's effective end, when its last pixels show: the end of its round, or the end of
    the rule of the half or the Monday 00:00 of a week to come without Pixel mystère if it comes
    first."""
    return min(end for end in (round_ends_at, rush_ends_at, monday_off) if end is not None)


def rushed(round_ends_at: datetime, rush_ends_at: datetime | None, ends_at: datetime) -> bool:
    """Whether the rule of the half brought the drawing's end forward: its end is that of the
    rule, before the end of its round."""
    return rush_ends_at is not None and ends_at == rush_ends_at < round_ends_at


def revealed_at(
    total: int, anchor_at: datetime, anchor_count: int, ends_at: datetime, now: datetime
) -> int:
    """The pixels shown `now`, in a straight line from `anchor_count` at `anchor_at` to all
    `total` at `ends_at`: `anchor + ceil((total − anchor) × elapsed / duration)`. Never fewer
    than the anchor's, and all of them from the end on."""
    if now >= ends_at:
        return total
    anchor = min(max(anchor_count, 0), total)
    if now <= anchor_at:
        return anchor
    # In real time: two Paris times subtract by the hours on the clock.
    start = anchor_at.astimezone(UTC)
    elapsed, duration = (
        _micros(now.astimezone(UTC) - start),
        _micros(ends_at.astimezone(UTC) - start),
    )
    return anchor + -(-(total - anchor) * elapsed // duration)


def masked(pixels: bytes, order: bytes, count: int) -> bytes:
    """The drawing with only its first `count` pixels in the reveal order; the others HIDDEN."""
    shown = bytearray([HIDDEN]) * len(pixels)
    for index in order_indices(order)[:count]:
        shown[index] = pixels[index]
    return bytes(shown)


def pixel_gain(shown: int, total: int) -> int:
    """What finding the word pays with `shown` pixels of `total` showing: 50 laurels with none,
    falling in a line to 3 with all of them, `50 − round(47 × shown / total)` (a half rounded up,
    to the finder's loss). The same for all at that moment."""
    done = min(max(shown, 0), total)
    span = PIXEL_START_GAIN - PIXEL_END_GAIN
    return PIXEL_START_GAIN - (span * done * 2 + total) // (2 * total)


def pixel_author_share(finders: int, players: int) -> int:
    """What a drawing owes its author on top of the bonus once `finders` of its `players` found
    the word: `ceil(25 × finders / players)`, at most 25, nothing without players. Half of 50
    players finding owes 13 (12.5 rounded up, to the author's gain); 4 players, 7, 13, 19 and
    25 after each find."""
    if players <= 0:
        return 0
    found = min(max(finders, 0), players)
    return (PIXEL_AUTHOR_SHARE_MAX * found + players - 1) // players


# Wordle: each newsroom has its word of the day, drawn from the word file's answers
# (domain/wordle_words.py) as its level allows, and kept.

WORDLE_LETTERS = 5
WORDLE_TRIES = 6
# What a word found pays, by the try that found it: the first, the second… the sixth.
WORDLE_GAINS = (32, 8, 6, 4, 2, 1)
# A word of this level or more, among the rarer ones, gives whoever missed it six times a last
# chance: its letters in alphabetical order, and a seventh try, which pays nothing.
WORDLE_LAST_CHANCE_LEVEL = 4
Mark = Literal["correct", "present", "absent"]
# A newsroom's level, 1 Facile, 2 Normal or 3 Difficile: how many tiers of the word file, from
# the most common, its words come from (None: all of them). Normal until the editor chooses.
WORDLE_LEVEL_TIERS: dict[int, int | None] = {1: 2, 2: 4, 3: None}
WORDLE_DEFAULT_LEVEL = 2
# Once a newsroom had every word its level allows, a word comes back only if it was not out in
# this many days before.
WORDLE_REPEAT_DAYS = 100


def wordle_answer(day: date) -> str:
    """The word every newsroom shared on a day (Paris) before each drew its own: picked from the
    answers written by hand by a hash of the date. It stays the word of a newsroom whose members
    had begun that day's game before its own word was drawn, the day the draw came in."""
    digest = hashlib.sha256(f"sibylle-wordle:{day.isoformat()}".encode()).digest()
    return ANSWERS[int.from_bytes(digest[:8], "big") % len(ANSWERS)]


def wordle_level(lists: WordLists, word: str) -> int | None:
    """A word's level: the rank of its tier in the file, from 1 for the first (the most common
    words), whatever the tiers are called; None for the lists written by hand, or a word in no
    tier."""
    if not lists.levelled:
        return None
    return next((rank for rank, tier in enumerate(lists.tiers, start=1) if word in tier), None)


def wordle_allowed(lists: WordLists, newsroom_level: int) -> tuple[str, ...]:
    """The words a newsroom's level allows, those of its first tiers; with the lists written by
    hand, every answer."""
    count = WORDLE_LEVEL_TIERS[newsroom_level] if lists.levelled else None
    return tuple(word for tier in lists.tiers[:count] for word in tier)


def wordle_pick(
    allowed: Sequence[str],
    history: Iterable[tuple[date, str]],
    day: date,
    choose: Callable[[Sequence[str]], str] = secrets.choice,
) -> str:
    """A newsroom's word of `day`, drawn at random among the allowed words it never had (its
    `history`: the day and word of each of its days); once it had them all, among those not out
    in the 100 days before; and when none is left, the one out the longest ago. `allowed` is
    never empty."""
    last: dict[str, date] = {}
    for when, word in history:
        if word not in last or when > last[word]:
            last[word] = when
    never = [word for word in allowed if word not in last]
    if never:
        return choose(never)
    since = day - timedelta(days=WORDLE_REPEAT_DAYS)
    rested = [word for word in allowed if last[word] < since]
    if rested:
        return choose(rested)
    return min(allowed, key=lambda word: last[word])


def wordle_word(text: str, guesses: Container[str], answer: str) -> str | None:
    """The word tried, normalized, if it may be tried: one of the `guesses`, or the word of the
    day itself, which may be missing from them; else None."""
    word = normalize_word(text)
    if len(word) != WORDLE_LETTERS:
        return None
    return word if word == answer or word in guesses else None


def wordle_marks(guess: str, answer: str) -> list[Mark]:
    """Each letter of `guess`: `correct` in its place, `present` elsewhere in the answer, else
    `absent`. A letter is marked as many times as the answer has it: the greens first, then the
    yellows from the left, so a double letter tried once in the answer shows one yellow only."""
    marks: list[Mark] = ["absent"] * len(guess)
    left = Counter(a for g, a in zip(guess, answer, strict=True) if g != a)
    for i, (g, a) in enumerate(zip(guess, answer, strict=True)):
        if g == a:
            marks[i] = "correct"
        elif left[g] > 0:
            marks[i] = "present"
            left[g] -= 1
    return marks


def wordle_tries(level: int | None) -> int:
    """How many tries a word gives: six, and the last chance's seventh from level 4 on; never
    for a word without a level."""
    if level is not None and level >= WORDLE_LAST_CHANCE_LEVEL:
        return WORDLE_TRIES + 1
    return WORDLE_TRIES


def wordle_tries_left(tries: int) -> int:
    """The tries left in a game still on after `tries`: six minus those made, and the last
    chance's seventh once six are missed (a game still on then has it)."""
    return max(WORDLE_TRIES - tries, 1)


def wordle_hint(word: str) -> str:
    """The last chance's hint: the word's letters in capitals and in alphabetical order, between
    spaces, a double letter twice. « matin » gives « A I M N T », « belle » « B E E L L »."""
    return " ".join(sorted(word.upper()))


def wordle_gain(tries: int) -> int:
    """What finding the word at that try pays: 32 laurels at the first, then 8, 6, 4, 2 and 1 at
    the sixth (`WORDLE_GAINS`); nothing at the last chance, the seventh."""
    return WORDLE_GAINS[tries - 1] if 1 <= tries <= len(WORDLE_GAINS) else 0


# Wordle's chain of wins (« chaîne de victoires », as for the pronos: domain/streaks.py): the
# days a member won in a row, from their first game on. Its stages (« paliers ») are the powers
# of 3, without end: from 3 to 8, from 9 to 26, from 27 to 80, and so on. Each stage has a joker,
# which keeps the chain once on a day missed and comes back each time the chain reaches a new
# power of 3; below 3, no joker. Every win in six tries or fewer pays the rank of the chain's
# stage on top.
WORDLE_STAGE_BASE = 3


def wordle_stage(chain: int) -> int:
    """The rank of the chain's stage: 0 below 3, 1 from 3 to 8, 2 from 9 to 26, 3 from 27 to 80,
    and so on. In integers, multiplying by 3: a logarithm gives 4.999… for 243."""
    rank, power = 0, WORDLE_STAGE_BASE
    while power <= chain:
        rank, power = rank + 1, power * WORDLE_STAGE_BASE
    return rank


@dataclass(frozen=True)
class WordleStreak:
    """A member's chain of Wordle wins: `current` days won in a row, and `joker`, whether the
    joker of its stage is still there to keep it on a day missed (never below 3)."""

    current: int
    joker: bool

    @property
    def shown(self) -> bool:
        """The flame shows from two wins in a row, as for the pronos, though the bonus and the
        joker only come at 3."""
        return self.current >= SHOWN_FROM

    @property
    def bonus(self) -> int:
        """What a win in six tries or fewer pays on top, the day's win counted in the chain: the
        rank of its stage, nothing below 3."""
        return wordle_stage(self.current)


def wordle_streak(days: Mapping[date, str], today: date) -> WordleStreak:
    """The member's chain on `today` (Paris), from how their game of each day they played stands
    (`won`, `lost` or `playing`). Every day counts from the first game's on: won when its game
    was, in six tries or at the last chance; missed otherwise, a day without a game too. A day
    missed takes the joker of the chain's stage if it is still there, and the chain stays; else
    the chain goes back to 0. Today counts only once its game is over: before that, the chain is
    the one of the evening before."""
    current, joker = 0, False
    if not days:
        return WordleStreak(current, joker)
    day = min(days)
    while day <= today:
        state = days.get(day)
        if day == today and state not in ("won", "lost"):
            break
        if state == "won":
            current += 1
            # A new power of 3 reached: the next stage, and its joker.
            if wordle_stage(current) > wordle_stage(current - 1):
                joker = True
        elif joker:
            joker = False
        else:
            current = 0
        day += timedelta(days=1)
    return WordleStreak(current, joker)


@dataclass(frozen=True)
class WordleResult:
    """A member's game of the day, once over: found or lost, in how many tries, and when."""

    member_id: uuid.UUID
    won: bool
    tries: int
    finished_at: datetime


def rank_wordle(results: Iterable[WordleResult]) -> list[tuple[int | None, WordleResult]]:
    """The ranking of the day: those who found the word first, from the fewest tries to the most
    (the last chance's seventh after the sixth) and, on a tie, the first to find; then those who
    lost, in the order their games ended. Each with their rank from 1, none for those who lost."""
    games = list(results)
    found = sorted((r for r in games if r.won), key=lambda r: (r.tries, r.finished_at))
    lost = sorted((r for r in games if not r.won), key=lambda r: r.finished_at)
    ranked: list[tuple[int | None, WordleResult]] = list(enumerate(found, start=1))
    ranked.extend((None, result) for result in lost)
    return ranked
