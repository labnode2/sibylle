import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, ForeignKey, Index, Text
from sqlalchemy.orm import Mapped, mapped_column

from sibylle import clock
from sibylle.db.base import Base, new_id
from sibylle.domain.briefs import State

# How a brief lays its image out: above the text, beside it, or behind its title.
LAYOUTS = ("top", "side", "cover")


class Brief(Base):
    """A brief (« brève »): a short article of the newsroom, with an image, a title, a subtitle
    and a text. It takes its place on la une among the open pronos, by its publication time, and
    stays in « Articles » once newer ones push it off. Until then it may be a draft, or wait for
    its time (domain/briefs.py)."""

    __tablename__ = "briefs"
    __table_args__ = (
        CheckConstraint("char_length(title) BETWEEN 3 AND 120", name="title_length"),
        CheckConstraint("char_length(subtitle) <= 200", name="subtitle_length"),
        CheckConstraint("char_length(description) <= 2000", name="description_length"),
        CheckConstraint(
            "layout IN (" + ", ".join(f"'{name}'" for name in LAYOUTS) + ")", name="layout"
        ),
        CheckConstraint("state IN (" + ", ".join(f"'{s}'" for s in State) + ")", name="state"),
        CheckConstraint("(state = 'scheduled') = (publish_at IS NOT NULL)", name="publish_at"),
        CheckConstraint("(state = 'published') = (published_at IS NOT NULL)", name="published_at"),
        Index("ix_briefs_org_id_published_at", "org_id", "published_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organisations.id"))
    title: Mapped[str] = mapped_column(Text)
    subtitle: Mapped[str | None] = mapped_column(Text)
    # As typed, line breaks kept.
    description: Mapped[str | None] = mapped_column(Text)
    image_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("uploads.id"))
    layout: Mapped[str] = mapped_column(Text, default="top", server_default="top")
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("memberships.id"))
    # domain/briefs.py: draft, scheduled or published.
    state: Mapped[str] = mapped_column(Text, default="published", server_default="published")
    # When a scheduled one comes out; none otherwise.
    publish_at: Mapped[datetime | None]
    # None until it is published.
    published_at: Mapped[datetime | None]
    updated_at: Mapped[datetime] = mapped_column(
        default=lambda: clock.now(), onupdate=lambda: clock.now()
    )
