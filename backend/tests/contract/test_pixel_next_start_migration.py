"""Migration 0041: each finished drawing gets when the next one may start, by the rule it ended
under, the first 12:00 (Paris) at least 4 hours after its end; the others get none."""

import asyncio
import uuid
from datetime import datetime

import pytest
from alembic import command
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import create_async_engine
from testcontainers.community.postgres import PostgresContainer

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


async def _insert(url: str, puzzles: list[tuple[uuid.UUID, str, datetime | None]]) -> None:
    member = uuid.uuid4()
    engine = create_async_engine(url)
    async with engine.begin() as conn:
        # The foreign keys are not what is tested here.
        for fk in ("author_membership_id_memberships", "org_id_organisations"):
            await conn.execute(
                text(f"ALTER TABLE pixel_puzzles DROP CONSTRAINT fk_pixel_puzzles_{fk}")
            )
        for puzzle, state, finished_at in puzzles:
            await conn.execute(
                text(
                    "INSERT INTO pixel_puzzles (id, org_id, author_membership_id, drawing, words,"
                    " words_normalized, reveal_order, state, started_at, finished_at, ends_at,"
                    " round_ends_at, reveal_anchor_at, created_at) VALUES (:p, :o, :m,"
                    " CAST(:d AS jsonb), '[\"Café\"]', '[\"cafe\"]', '\\x00', :s, now(), :f,"
                    " now(), now(), now(), now())"
                ),
                {
                    "p": puzzle,
                    "o": uuid.uuid4(),
                    "m": member,
                    "d": DRAWING,
                    "s": state,
                    "f": finished_at,
                },
            )
    await engine.dispose()


def test_finished_drawings_get_the_next_start_of_their_end() -> None:
    at_eight, at_ten, before_eight, summer, active = (uuid.uuid4() for _ in range(5))
    with PostgresContainer("postgres:18", driver="asyncpg") as postgres:
        url = postgres.get_connection_url()
        config = alembic_config(url)
        command.upgrade(config, "0040")
        asyncio.run(
            _insert(
                url,
                [
                    (at_eight, "finished", datetime(2026, 12, 7, 8, 0, tzinfo=PARIS)),
                    (at_ten, "finished", datetime(2026, 12, 2, 10, 0, tzinfo=PARIS)),
                    (before_eight, "finished", datetime(2026, 12, 2, 7, 59, tzinfo=PARIS)),
                    # The night summer time ends: 4 hours after 23:30 is 02:30 on the clock.
                    (summer, "finished", datetime(2026, 10, 24, 23, 30, tzinfo=PARIS)),
                    (active, "active", None),
                ],
            )
        )
        command.upgrade(config, "0041")
        rows = dict(
            (row[0], row[1])
            for row in asyncio.run(_run(url, "SELECT id, next_start_at FROM pixel_puzzles"))
        )
        # Ended at 08:00: 12:00 the same day. At 10:00: the next day's. Just before 08:00: the
        # same day's.
        assert rows[at_eight] == datetime(2026, 12, 7, 12, 0, tzinfo=PARIS)
        assert rows[at_ten] == datetime(2026, 12, 3, 12, 0, tzinfo=PARIS)
        assert rows[before_eight] == datetime(2026, 12, 2, 12, 0, tzinfo=PARIS)
        assert rows[summer] == datetime(2026, 10, 25, 12, 0, tzinfo=PARIS)
        assert rows[active] is None
        # From now on a finished drawing always has it.
        finish = "UPDATE pixel_puzzles SET state = 'finished' WHERE id = :p"
        with pytest.raises(IntegrityError):
            asyncio.run(_run(url, finish, {"p": active}))
        command.downgrade(config, "0040")
        columns = asyncio.run(
            _run(
                url,
                "SELECT column_name FROM information_schema.columns"
                " WHERE table_name = 'pixel_puzzles' AND column_name = 'next_start_at'",
            )
        )
        assert columns == []
