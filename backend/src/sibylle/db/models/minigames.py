import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Identity,
    Index,
    LargeBinary,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from sibylle import clock
from sibylle.db.base import Base, new_id
from sibylle.domain.wordle_words import MAX_TIERS


class RunnerRun(Base):
    """A run of the ball's race: opened by the server (seed, start), finished with a score."""

    __tablename__ = "runner_runs"
    __table_args__ = (
        CheckConstraint("score >= 0", name="score"),
        CheckConstraint("duration_ms >= 0", name="duration_ms"),
        CheckConstraint("(finished_at IS NULL) = (score IS NULL)", name="finished_with_score"),
        Index("ix_runner_runs_org_id_week_start", "org_id", "week_start"),
        Index("ix_runner_runs_membership_id_week_start", "membership_id", "week_start"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organisations.id"))
    membership_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("memberships.id"))
    # The Monday (Paris) of the week the run counts for.
    week_start: Mapped[date]
    seed: Mapped[int]
    started_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())
    finished_at: Mapped[datetime | None]
    score: Mapped[int | None]
    duration_ms: Mapped[int | None]


class MinigamePayout(Base):
    """A period of a mini-game already paid: the job pays each one once."""

    __tablename__ = "minigame_payouts"

    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organisations.id"), primary_key=True)
    game: Mapped[str] = mapped_column(Text, primary_key=True)
    period_key: Mapped[str] = mapped_column(Text, primary_key=True)
    paid_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())


class GameWeek(Base):
    """A week the editor planned (US12): its games, whatever an ordinary week has."""

    __tablename__ = "game_weeks"
    __table_args__ = (
        CheckConstraint("extract(isodow FROM week_start) = 1", name="monday"),
        CheckConstraint("games <@ ARRAY['runner', 'pixel']::text[]", name="games"),
    )

    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organisations.id"), primary_key=True)
    # The Monday (Paris) of the week.
    week_start: Mapped[date] = mapped_column(primary_key=True)
    # In their usual order, each once; empty for a week without a game.
    games: Mapped[list[str]] = mapped_column(ARRAY(Text))
    updated_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())


class GameDefault(Base):
    """The games of an ordinary week from `from_week` on: a week without a planning of its own
    takes the latest one not after it (research.md J7)."""

    __tablename__ = "game_defaults"
    __table_args__ = (
        CheckConstraint("extract(isodow FROM from_week) = 1", name="monday"),
        CheckConstraint("games <@ ARRAY['runner', 'pixel']::text[]", name="games"),
    )

    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organisations.id"), primary_key=True)
    # A Monday (Paris): a change holds from the week after the one it was made in.
    from_week: Mapped[date] = mapped_column(primary_key=True)
    games: Mapped[list[str]] = mapped_column(ARRAY(Text))
    updated_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())


class PixelPuzzle(Base):
    """A Pixel mystère drawing: queued, then active (one per newsroom), then finished.

    In play, its pixels show in a straight line from its anchor (`reveal_anchor_at` and
    `reveal_anchor_count`, at first its opening and none) to all of them at `ends_at`, its
    effective end (domain `drawing_end`): the end of its round (`round_ends_at`), or sooner the
    end of the rule of the half (`rush_ends_at`, once more than half of the players found) or the
    Monday 00:00 of a week to come without Pixel mystère. Each time the end moves, the anchor
    moves to the pixels showing then: never one fewer, only another pace (research.md J4).

    Once finished, `next_start_at` says when the next drawing may start: the first 12:00 at least
    4 hours after its end, or after the end it would have had when everyone found the word."""

    __tablename__ = "pixel_puzzles"
    __table_args__ = (
        CheckConstraint("state IN ('queued', 'active', 'finished')", name="state"),
        CheckConstraint(
            "state <> 'active' OR (ends_at IS NOT NULL AND round_ends_at IS NOT NULL"
            " AND reveal_anchor_at IS NOT NULL)",
            name="active_end",
        ),
        CheckConstraint("state <> 'finished' OR next_start_at IS NOT NULL", name="finished_next"),
        CheckConstraint("char_length(description) <= 280", name="description_length"),
        Index(
            "uq_pixel_puzzles_org_id_active",
            "org_id",
            unique=True,
            postgresql_where=text("state = 'active'"),
        ),
        Index("ix_pixel_puzzles_org_id_state", "org_id", "state"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organisations.id"))
    author_membership_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("memberships.id"))
    drawing: Mapped[dict[str, Any]]
    # The words that fit the drawing, as the author wrote them (the first is the main one), and
    # the same normalized (see `normalize_word`): any of them is a right answer.
    words: Mapped[list[str]] = mapped_column(JSONB)
    words_normalized: Mapped[list[str]] = mapped_column(JSONB)
    # The author's caption, as typed (line breaks kept), shown to everyone from the start.
    description: Mapped[str | None] = mapped_column(Text)
    # The pixels in the order they show, two bytes each, drawn once at creation.
    reveal_order: Mapped[bytes] = mapped_column(LargeBinary)
    # The pixels shown at the worker's last minute, or the anchor's when the end moved.
    revealed_count: Mapped[int] = mapped_column(default=0, server_default="0")
    state: Mapped[str] = mapped_column(Text, default="queued", server_default="queued")
    started_at: Mapped[datetime | None]
    # Set at the opening, kept once finished. `finished_at` is the end itself when the drawing
    # ran to it, even if the worker noticed a little later: the next one starts from there.
    ends_at: Mapped[datetime | None]
    round_ends_at: Mapped[datetime | None]
    rush_ends_at: Mapped[datetime | None]
    reveal_anchor_at: Mapped[datetime | None]
    reveal_anchor_count: Mapped[int] = mapped_column(default=0, server_default="0")
    finished_at: Mapped[datetime | None]
    next_start_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())


class PixelGuess(Base):
    """A guess; three a day (Paris) per member and drawing."""

    __tablename__ = "pixel_guesses"
    __table_args__ = (
        Index("ix_pixel_guesses_puzzle_id_membership_id_day", "puzzle_id", "membership_id", "day"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    puzzle_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("pixel_puzzles.id"))
    membership_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("memberships.id"))
    guess_normalized: Mapped[str] = mapped_column(Text)
    correct: Mapped[bool]
    day: Mapped[date]
    created_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())


class PixelFind(Base):
    """Who found the word, in order, and what it paid (10, 7, 5, then 3 laurels)."""

    __tablename__ = "pixel_finds"
    __table_args__ = (
        UniqueConstraint("puzzle_id", "membership_id"),
        UniqueConstraint("puzzle_id", "rank"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    puzzle_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("pixel_puzzles.id"))
    membership_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("memberships.id"))
    rank: Mapped[int]
    laurels: Mapped[int]
    found_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())


class WordleGame(Base):
    """A member's Wordle of a day (Paris): the words tried so far, and how it ended. The word is
    the newsroom's word of that day (`WordleDay`). Once won, `laurels` is what the tries paid and
    `streak_bonus` what the chain of wins paid on top (0 below 3, at the last chance, and for
    the games won before the chain came)."""

    __tablename__ = "wordle_games"
    __table_args__ = (
        UniqueConstraint("membership_id", "day"),
        CheckConstraint("state IN ('playing', 'won', 'lost')", name="state"),
        CheckConstraint("(state = 'playing') = (finished_at IS NULL)", name="finished"),
        Index("ix_wordle_games_org_id_day", "org_id", "day"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organisations.id"))
    membership_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("memberships.id"))
    day: Mapped[date]
    guesses: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list, server_default="{}")
    state: Mapped[str] = mapped_column(Text, default="playing", server_default="playing")
    laurels: Mapped[int | None]
    streak_bonus: Mapped[int | None]
    # Won while a « Wordle doublé » of la roue de la fortune waited: the tries' laurels paid twice.
    doubled: Mapped[bool] = mapped_column(default=False, server_default=text("false"))
    # The first try's time; and when the game was won or lost, which the ranking of the day uses.
    created_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())
    finished_at: Mapped[datetime | None]


class WordleList(Base):
    """A version of Wordle's word file (domain/wordle_words.py), kept once it passed its checks:
    the worker adds a row only when the file changed. The game uses the latest row."""

    __tablename__ = "wordle_lists"

    # In the order the versions came: the latest has the greatest.
    id: Mapped[int] = mapped_column(Identity(), primary_key=True)
    # Of the file as downloaded, which the next download is compared with.
    sha256: Mapped[str] = mapped_column(Text)
    content: Mapped[dict[str, Any]]
    # When this version was first downloaded, and when it was last found unchanged.
    fetched_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())
    checked_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())


class WordleDay(Base):
    """A newsroom's word of a day (Paris), drawn once and kept: neither the word nor its level
    change after, whatever the word file or the newsroom's level become. `level` is the rank of
    the word's tier in the file it came from, 1 to 6; null for the lists written by hand."""

    __tablename__ = "wordle_days"
    __table_args__ = (
        CheckConstraint("word ~ '^[a-z]{5}$'", name="word"),
        CheckConstraint(f"level BETWEEN 1 AND {MAX_TIERS}", name="level"),
    )

    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organisations.id"), primary_key=True)
    day: Mapped[date] = mapped_column(primary_key=True)
    word: Mapped[str] = mapped_column(Text)
    level: Mapped[int | None]
    created_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())
