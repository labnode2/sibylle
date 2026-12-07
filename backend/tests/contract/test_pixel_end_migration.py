"""Migration 0040: the drawing in play keeps the pixels it shows, and gets its effective end,
08:00 seven days after the day it started, but no sooner than an hour from now."""

import asyncio
import uuid
from datetime import datetime, timedelta

import pytest
from alembic import command
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from testcontainers.community.postgres import PostgresContainer

from sibylle import clock
from sibylle.db.migrate import alembic_config
from sibylle.domain.seasons import PARIS

pytestmark = pytest.mark.contract

DRAWING = '{"size": 16, "palette": "base-v1", "pixels": ""}'


async def _run(
    url: str, sql: str, params: dict[str, object] | None = None
) -> list[tuple[object, ...]]:
    engine = create_async_engine(url)
    async with engine.begin() as conn:
        result = await conn.execute(text(sql), params or {})
        rows = [tuple(r) for r in result] if result.returns_rows else []
    await engine.dispose()
    return rows


async def _insert(url: str, puzzles: list[tuple[uuid.UUID, str, datetime | None, int]]) -> None:
    org, member = uuid.uuid4(), uuid.uuid4()
    engine = create_async_engine(url)
    async with engine.begin() as conn:
        # The foreign keys are not what is tested here.
        for fk in ("author_membership_id_memberships", "org_id_organisations"):
            await conn.execute(
                text(f"ALTER TABLE pixel_puzzles DROP CONSTRAINT fk_pixel_puzzles_{fk}")
            )
        for puzzle, state, started_at, revealed in puzzles:
            await conn.execute(
                text(
                    "INSERT INTO pixel_puzzles (id, org_id, author_membership_id, drawing, words,"
                    " words_normalized, reveal_order, revealed_count, state, started_at,"
                    " created_at) VALUES (:p, :o, :m, CAST(:d AS jsonb), '[\"Café\"]',"
                    " '[\"cafe\"]', '\\x00', :r, :s, :t, now())"
                ),
                {
                    "p": puzzle,
                    "o": uuid.uuid4() if state == "active" else org,
                    "m": member,
                    "d": DRAWING,
                    "r": revealed,
                    "s": state,
                    "t": started_at,
                },
            )
    await engine.dispose()


def test_the_drawing_in_play_keeps_its_pixels_and_gets_its_end(
    fake_clock: clock.FakeClock,
) -> None:
    # Migrated on Monday 7 December at 07:30, the app's clock.
    now = datetime(2026, 12, 7, 7, 30, tzinfo=PARIS)
    fake_clock.set(now)
    started, late, queued = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
    with PostgresContainer("postgres:18", driver="asyncpg") as postgres:
        url = postgres.get_connection_url()
        config = alembic_config(url)
        command.upgrade(config, "0039")
        asyncio.run(
            _insert(
                url,
                [
                    (started, "active", datetime(2026, 12, 1, 10, 0, tzinfo=PARIS), 210),
                    (late, "active", datetime(2026, 11, 30, 8, 0, tzinfo=PARIS), 250),
                    (queued, "queued", None, 0),
                ],
            )
        )
        command.upgrade(config, "0040")
        rows = {
            row[0]: row[1:]
            for row in asyncio.run(
                _run(
                    url,
                    "SELECT id, reveal_anchor_at, reveal_anchor_count, revealed_count,"
                    " round_ends_at, ends_at, rush_ends_at FROM pixel_puzzles",
                )
            )
        }
        # Started on Tuesday at 10:00: the screens show 256 × 141.5 / 168 = 215.6 pixels by the
        # old rule (the worker last recorded fewer); from there to next Tuesday at 08:00.
        anchor_at, count, revealed, round_ends, ends, rush = rows[started]
        assert isinstance(anchor_at, datetime) and abs(anchor_at - now) < timedelta(seconds=30)
        assert (count, revealed, rush) == (216, 216, None)
        assert round_ends == ends == datetime(2026, 12, 8, 8, 0, tzinfo=PARIS)
        # Started a week ago at 08:00: its 08:00 is half an hour away, so an hour from now.
        _, count, _, round_ends, ends, _ = rows[late]
        assert count == 256
        assert isinstance(ends, datetime) and round_ends == ends
        assert abs(ends - (anchor_at + timedelta(hours=1))) < timedelta(seconds=1)
        # A drawing waiting gets its end when it starts.
        assert rows[queued] == (None, 0, 0, None, None, None)
        command.downgrade(config, "0039")
        columns = asyncio.run(
            _run(
                url,
                "SELECT column_name FROM information_schema.columns"
                " WHERE table_name = 'pixel_puzzles' AND column_name LIKE '%ends_at'",
            )
        )
        assert columns == []
