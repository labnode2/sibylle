"""Request and response bodies (contracts/rest-api.md). Responses never carry a member's name,
first name or e-mail, except `Me`, which is the account's own."""

import uuid
from collections.abc import Iterable
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Any, Literal, Self

from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)
from pydantic_core import PydanticCustomError

from sibylle import clock
from sibylle.db.models import Account, Membership, Organisation
from sibylle.domain.coins import gold
from sibylle.domain.game_schedule import GAMES, Game
from sibylle.domain.notifications import allowed_push_endpoint
from sibylle.domain.seasons import edition_number

EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"

Email = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=254, pattern=EMAIL_PATTERN)
]
Pseudo = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=24)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
Role = Literal["reader", "journalist", "editor"]
Theme = Literal["auto", "light", "dark"]


class PixelImage(BaseModel):
    size: Literal[16, 32]
    palette: Literal["base-v1"]
    pixels: str


# Responses


class OrgCard(BaseModel):
    id: uuid.UUID
    title: str
    logo: PixelImage
    background_key: str

    @classmethod
    def of(cls, org: Organisation) -> Self:
        return cls.model_validate(org, from_attributes=True)


class MemberPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    pseudo: str
    avatar: PixelImage
    frame: str | None = None
    animation: str | None = None
    role: Role
    joined_at: datetime

    @classmethod
    def of(cls, member: Membership) -> Self:
        return cls.model_validate(member, from_attributes=True)


class MemberListed(MemberPublic):
    """A member in the newsroom's list, with their chain of wins under way (US13) and their green
    laurels, which their press card shows too (the editor adjusts them from this list)."""

    streak: int
    balance: int


class MemberSelf(MemberPublic):
    # Green laurels: what the member can stake.
    balance: int
    # Gold laurels: the balance plus the stakes in play; each Monday turns them into coins.
    gold: int
    season_score: int
    coins: int
    unlocked_colors: list[int] = []
    # The press card seen without an account (US15), and the token of its address
    # (/carte/<token>), drawn the first time it goes public and kept afterwards.
    card_public: bool = False
    card_token: str | None = None

    @classmethod
    def build(cls, member: Membership, *, in_play: int, unlocked: Iterable[int] = ()) -> Self:
        return cls(
            **MemberPublic.of(member).model_dump(),
            balance=member.balance,
            gold=gold(member.balance, in_play),
            season_score=member.season_score,
            coins=member.coins,
            unlocked_colors=sorted(unlocked),
            card_public=member.card_public,
            card_token=member.card_token,
        )


class MembershipEntry(BaseModel):
    org: OrgCard
    membership: MemberSelf
    # The newsroom's bubble in the lists of newsrooms: the bubbles of its menus added up, so that
    # it always leads somewhere and goes with them (notifications.md, « Dans l'appli »).
    waiting: int = 0
    # The newsroom's only editor while others stay: they name another one before leaving or
    # deleting their account (`last_editor`).
    sole_editor: bool = False


class Features(BaseModel):
    """The features this machine shows (FEATURE_<NAME>, config.py): a hidden one is left out of
    the interface, and its routes answer 404."""

    wheel: bool


class Me(BaseModel):
    id: uuid.UUID
    email: str
    first_name: str
    last_name: str
    email_verified: bool
    theme: Theme
    reduce_motion: bool
    locale: str
    # The welcome pop-up that explains the game has been closed.
    welcomed: bool
    memberships: list[MembershipEntry]

    @classmethod
    def of(
        cls,
        account: Account,
        memberships: list[tuple[Organisation, Membership]],
        in_play: dict[uuid.UUID, int],
        waiting: dict[uuid.UUID, int],
        sole_editors: set[uuid.UUID],
    ) -> Self:
        return cls(
            id=account.id,
            email=account.email or "",
            first_name=account.first_name or "",
            last_name=account.last_name or "",
            email_verified=account.email_verified_at is not None,
            theme=account.theme,
            reduce_motion=account.reduce_motion,
            locale=account.locale,
            welcomed=account.welcomed_at is not None,
            memberships=[
                MembershipEntry(
                    org=OrgCard.of(org),
                    membership=MemberSelf.build(member, in_play=in_play.get(member.id, 0)),
                    waiting=waiting.get(member.id, 0),
                    sole_editor=member.id in sole_editors,
                )
                for org, member in memberships
            ],
        )


class Org(OrgCard):
    starting_balance: int
    max_base_gain: int
    early_bird_pct: int
    early_bird_count: int
    editor_note: str | None
    charter: str
    # Only the editor sees the access code.
    access_code: str | None
    member_count: int
    # « N° 305 »: the day of the newsroom's life, its first day being N° 1 (Paris time).
    edition_number: int
    my_membership: MemberSelf

    @classmethod
    def build(
        cls,
        org: Organisation,
        me: Membership,
        member_count: int,
        *,
        in_play: int,
        unlocked: Iterable[int] = (),
    ) -> Self:
        return cls(
            **OrgCard.of(org).model_dump(),
            starting_balance=org.starting_balance,
            max_base_gain=org.max_base_gain,
            early_bird_pct=org.early_bird_pct,
            early_bird_count=org.early_bird_count,
            editor_note=org.editor_note,
            charter=org.charter,
            access_code=org.access_code if me.role == "editor" else None,
            member_count=member_count,
            edition_number=edition_number(org.created_at, clock.now()),
            my_membership=MemberSelf.build(me, in_play=in_play, unlocked=unlocked),
        )


class OrgCreated(BaseModel):
    org: Org
    membership: MemberSelf


class InvitationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    kind: Literal["link", "email"]
    email: str | None
    role: Role
    max_uses: int
    use_count: int
    places_left: int
    expires_at: datetime
    revoked_at: datetime | None
    created_at: datetime


class InvitationCreated(BaseModel):
    invitation: InvitationOut
    # Shown once, for links only: the token is never stored in clear.
    url: str | None


class JoinPreview(BaseModel):
    org: OrgCard
    member_count: int
    places_left: int | None
    invited_by_pseudo: str | None
    # The role on joining: the invitation's, or reader with the access code.
    role: Role
    charter: str
    already_member: bool


class Joined(BaseModel):
    org: OrgCard
    membership: MemberSelf


# Requests


class MePatch(BaseModel):
    """The account's own settings. Names and e-mail change in Keycloak, which Sibylle copies at
    each sign-in (specs/002-keycloak-auth/contracts/auth.md)."""

    theme: Theme | None = None
    reduce_motion: bool | None = None
    locale: Literal["fr"] | None = None
    # The welcome pop-up has been closed; it does not come back.
    welcomed: Literal[True] | None = None


class AccountDeletion(BaseModel):
    confirm: Literal[True]


class OrgIn(BaseModel):
    title: Title
    background_key: str
    # Without one, the newsroom takes the default logo.
    logo: PixelImage | None = None
    pseudo: Pseudo
    avatar: PixelImage


class ShowcaseRef(BaseModel):
    """An object of the member's collection, one of their engraved trophies, or one of the gold
    plaques of their Scoops (its spin's id)."""

    kind: Literal["item", "trophy", "plaque"]
    id: uuid.UUID


class MemberPatch(BaseModel):
    pseudo: Pseudo | None = None
    avatar: PixelImage | None = None
    # A frame of the member's collection; null takes the frame off.
    avatar_frame_item_id: uuid.UUID | None = None
    # An animation of the member's collection around the avatar; null takes it off.
    avatar_animation_item_id: uuid.UUID | None = None
    # What the press card shows, in order: three at most; an empty list shows nothing.
    showcase: list[ShowcaseRef] | None = Field(default=None, max_length=3)
    # The press card seen by anyone with its link, without an account (US15).
    card_public: bool | None = None


class LinkInvitationIn(BaseModel):
    kind: Literal["link"]
    max_uses: int = Field(ge=1, le=500)
    expires_at: AwareDatetime
    role: Role = "reader"


class EmailInvitationIn(BaseModel):
    kind: Literal["email"]
    email: Email
    role: Role = "reader"


InvitationIn = Annotated[LinkInvitationIn | EmailInvitationIn, Field(discriminator="kind")]


class JoinSource(BaseModel):
    token: str | None = None
    code: str | None = None

    @model_validator(mode="after")
    def _one_source(self) -> Self:
        if bool(self.token) == bool(self.code):
            raise ValueError("give either an invitation token or an access code")
        return self


class JoinIn(JoinSource):
    pseudo: Pseudo
    avatar: PixelImage
    charter_accepted: Literal[True]


def drawing(image: PixelImage | None) -> dict[str, Any] | None:
    return image.model_dump() if image else None


# Pronos and bets

# « member »: « Qui… ? », the answers are members of the newsroom picked by the author.
Kind = Literal["choice", "yes_no", "number", "date", "member"]
PronoState = Literal["proposed", "rejected", "scheduled", "open", "closed", "resolved", "cancelled"]


class SectionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    position: int


class PronoSummary(BaseModel):
    id: uuid.UUID
    # « PRONO N° 128 »: its number in the newsroom.
    number: int
    kind: Kind
    question: str
    section: SectionOut
    state: PronoState
    base_gain: int
    opens_at: datetime | None
    closes_at: datetime | None
    open_ended: bool
    result_expected_at: datetime | None
    number_unit: str | None
    link_url: str | None
    image_url: str | None
    bet_count: int
    pot: int
    relaunch_count: int
    # The messages of its discussion (US14).
    message_count: int
    created_by: MemberPublic
    # Published in a season that is over: the bets placed then pay in coins once the newsroom
    # has closed it (`bets.in_coins`).
    past_season: bool


class OptionOut(BaseModel):
    """An answer of a choice, yes/no or member prono: `count` bets in force chose it, staking
    `stake_total` laurels, which are `share_pct` % of the laurels staked on those bets (rounded;
    0 while nothing is staked). On a member prono, `member` is the person it names and `label`
    their pseudo."""

    id: uuid.UUID
    label: str
    member: MemberPublic | None = None
    is_correct: bool | None
    count: int
    stake_total: int
    share_pct: int


class BucketOut(BaseModel):
    """A value, or a range of values, of a number or date prono: `count` bets in force, their
    `stake_total` laurels and its `share_pct` % of the laurels staked, as for an answer."""

    label: str
    count: int
    stake_total: int
    share_pct: int


class BetOut(BaseModel):
    id: uuid.UUID
    member: MemberPublic
    option_id: uuid.UUID | None
    number_value: Decimal | None
    date_value: date | None
    answer: str
    stake: int
    rank: int
    placed_at: datetime
    superseded: bool
    outcome: Literal["pending", "won", "lost", "refunded"]
    payout: int
    # Its season closed before it was settled: what it brings (its payout, or its stake given
    # back) comes in coins, not laurels.
    in_coins: bool


class PronoEventOut(BaseModel):
    """A step in the history of a prono. An edit's `data` lists what changed:
    `{"changes": [{"field", "before", "after"}]}` (data-model.md, prono_events)."""

    kind: str
    at: datetime
    data: dict[str, Any]
    # Who did it; None for what the worker does (opening, closing).
    by: MemberPublic | None


class WinnerOut(BaseModel):
    member: MemberPublic
    bet_id: uuid.UUID
    stake: int
    payout: int
    base_gain: int
    early_bird: int
    pot_share: int
    # Paid in coins: the bet's season was closed before the result.
    in_coins: bool


class SpecialEditionOut(BaseModel):
    """The published result of a prono: who won what, and whether the pot was lost."""

    settlement_seq: int
    kind: Literal["resolution", "correction", "cancellation"]
    result: str | None
    settled_at: datetime
    # « VALIDÉ PAR INÈS »: who designated the result, corrected it or cancelled the prono.
    settled_by: MemberPublic
    pot: int
    pot_lost: bool
    winners: list[WinnerOut]


# What an edit can no longer change once someone bet (domain/betting.py, `locked_fields`).
LockedField = Literal[
    "kind", "options", "open_ended", "base_gain", "number_unit", "opens_at", "closes_at"
]


class PronoDetail(PronoSummary):
    # Under the question on its page only (not in the lists), as typed: line breaks kept.
    description: str | None
    # The upload behind `image_url`, for the edit form.
    image_id: uuid.UUID | None
    options: list[OptionOut]
    distribution: list[BucketOut]
    bets: list[BetOut]
    my_bet: BetOut | None
    can_rebet: bool
    # Open-ended date prono: the first day (Paris) the member may bet a new date, once theirs has
    # passed and at most once a calendar month; null without an active bet or once settled.
    rebet_from: date | None = None
    can_edit: bool
    # « Supprimer », for the editor on a cancelled prono (lifecycle.can_delete).
    can_delete: bool
    # With `can_edit`, what the member's edit cannot change: empty until the first bet.
    locked_fields: list[LockedField]
    # Each emoji given and by how many members, in the order first given; the member's own; and
    # for each, the pseudos of the others who gave it, in the order given (services.reactions).
    reactions: dict[str, int]
    my_reactions: list[str]
    reactors: dict[str, list[str]]
    # Why a journalist turned the proposal down; its author sees it.
    rejected_reason: str | None = None
    my_reports: list[ReportOut] = []
    events: list[PronoEventOut]
    special_edition: SpecialEditionOut | None = None


class PronoListItem(PronoSummary):
    # The pot is shown in coins: the member's bet in force on it pays in coins, or, without one,
    # the prono takes no more bets and all its bets pay in coins (services.pronos.pot_in_coins).
    pot_in_coins: bool


class PronoList(BaseModel):
    items: list[PronoListItem]
    next_cursor: str | None


# The discussion of a prono (US14)


class MessageIn(BaseModel):
    # 1 to 500 characters once the spaces around are gone; the service says which is wrong.
    body: Annotated[str, StringConstraints(max_length=2000)]
    # The members tagged with « @pseudo » in the body: active members of the newsroom.
    mentions: Annotated[list[uuid.UUID], Field(max_length=20)] = []


class Mention(BaseModel):
    id: uuid.UUID
    pseudo: str


class MessageOut(BaseModel):
    id: uuid.UUID
    author: MemberPublic
    body: str
    mentions: list[Mention]
    created_at: datetime
    likes: int
    # Whether the member reading likes it, and the pseudos of who does, in the order they did.
    liked: bool
    likers: list[str]
    # For its author and the editor.
    can_delete: bool


class MessagePage(BaseModel):
    # Oldest first; `has_more` when older ones are left.
    items: list[MessageOut]
    has_more: bool


# Context, precise rules, a source: 1 000 characters at most once the spaces around are gone;
# empty, none (`create_prono`, `edit_prono`).
Description = Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)]


class PronoIn(BaseModel):
    kind: Kind
    question: Annotated[str, StringConstraints(max_length=500)]
    description: Description | None = None
    section_id: uuid.UUID
    options: list[Annotated[str, StringConstraints(max_length=200)]] = Field(
        default_factory=list, max_length=100
    )
    # A member prono's answers: members of the newsroom, in order, two at least (`422
    # validation_error`, `fields.member_ids`: `too_few`, `invalid` when one comes twice, `unknown`
    # outside the newsroom). Empty for the other kinds.
    member_ids: list[uuid.UUID] = Field(default_factory=list, max_length=100)
    base_gain: int
    link_url: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None = None
    image_id: uuid.UUID | None = None
    opens_at: AwareDatetime | None = None
    closes_at: AwareDatetime | None = None
    open_ended: bool = False
    result_expected_at: AwareDatetime | None = None
    number_unit: Annotated[str, StringConstraints(strip_whitespace=True, max_length=20)] | None = (
        None
    )


class PronoPatch(BaseModel):
    kind: Kind | None = None
    question: Annotated[str, StringConstraints(max_length=500)] | None = None
    description: Description | None = None
    section_id: uuid.UUID | None = None
    options: list[Annotated[str, StringConstraints(max_length=200)]] | None = Field(
        default=None, max_length=100
    )
    member_ids: list[uuid.UUID] | None = Field(default=None, max_length=100)
    base_gain: int | None = None
    link_url: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None = None
    image_id: uuid.UUID | None = None
    opens_at: AwareDatetime | None = None
    closes_at: AwareDatetime | None = None
    open_ended: bool | None = None
    result_expected_at: AwareDatetime | None = None
    number_unit: Annotated[str, StringConstraints(strip_whitespace=True, max_length=20)] | None = (
        None
    )


class BetIn(BaseModel):
    """The answer the prono's kind asks for, and the stake: at least 1 laurel (`422
    validation_error`, `fields.stake: too_low`) and at most the balance (`409
    insufficient_balance`)."""

    option_id: uuid.UUID | None = None
    number_value: Annotated[Decimal, Field(max_digits=14, decimal_places=2)] | None = None
    date_value: date | None = None
    # A negative stake is refused here (`greater_than_equal`), a stake of 0 by the rules of the
    # game (`too_low`, domain/betting.py).
    stake: int = Field(ge=0)


class UploadOut(BaseModel):
    id: uuid.UUID
    width: int
    height: int


class ResultIn(BaseModel):
    """The correct options of a choice, yes/no or member prono, or the real number or date."""

    correct_option_ids: list[uuid.UUID] | None = Field(default=None, max_length=100)
    result_number: Annotated[Decimal, Field(max_digits=14, decimal_places=2)] | None = None
    result_date: date | None = None


Reason = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]


class RelaunchIn(BaseModel):
    closes_at: AwareDatetime
    result_expected_at: AwareDatetime | None = None
    reason: Reason | None = None


class ValidateIn(BaseModel):
    # The proposal's own gain when left out.
    base_gain: int | None = Field(default=None, ge=0)


class RejectIn(BaseModel):
    reason: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None = None


class CancelIn(BaseModel):
    reason: Reason | None = None


class ReportIn(BaseModel):
    kind: Literal["result_error", "content"]
    message: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None = None


class ReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    prono_id: uuid.UUID
    kind: Literal["result_error", "content"]
    message: str | None
    state: Literal["open", "resolved", "dismissed"]
    created_at: datetime
    handled_at: datetime | None = None
    # The editor's note to the author when handling it.
    resolution_note: str | None = None


class PronoRef(BaseModel):
    id: uuid.UUID
    question: str
    # A deleted prono (cancelled, then deleted): its page answers 404, so nothing links to it.
    deleted: bool


class ReportDetail(ReportOut):
    """A report as the editor sees it, with its prono and its author."""

    prono: PronoRef
    reporter: MemberPublic


class HandleIn(BaseModel):
    state: Literal["resolved", "dismissed"]
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None = None


class LeaderboardRow(BaseModel):
    rank: int
    member: MemberPublic
    value: int
    is_me: bool
    # The member's chain of wins under way, whatever the period (US13).
    streak: int


class Leaderboard(BaseModel):
    # "2026-11" (month), "2026-autumn" (season) or "all_time"; the interface words it.
    period_label: str
    rows: list[LeaderboardRow]


class SeasonOut(BaseModel):
    year: int
    name: Literal["spring", "summer", "autumn", "winter"]
    starts_at: datetime
    ends_at: datetime


class FrontProno(PronoSummary):
    """A prono of la une, with the split of the answers its gauge draws."""

    options: list[OptionOut]
    distribution: list[BucketOut]


class LatestResult(BaseModel):
    prono: PronoSummary
    result: str | None
    resolved_at: datetime | None
    # The member's own bet, when they played.
    my_outcome: Literal["pending", "won", "lost", "refunded"] | None
    my_payout: int | None
    # Its payout came in coins: its season was closed before the result.
    my_in_coins: bool | None


# The briefs of la une (« brèves »)

# Image above the text, beside it, or behind the title and the subtitle.
BriefLayout = Literal["top", "side", "cover"]
# A draft is its author's alone; a scheduled one is the newsroom's writers' until its time.
BriefState = Literal["draft", "scheduled", "published"]
BriefTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=120)]
BriefSubtitle = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
BriefText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]


class BriefIn(BaseModel):
    title: BriefTitle
    subtitle: BriefSubtitle | None = None
    description: BriefText | None = None
    image_id: uuid.UUID | None = None
    layout: BriefLayout = "top"
    state: BriefState = "published"
    # When a scheduled brief comes out; ignored otherwise.
    publish_at: AwareDatetime | None = None


class BriefPatch(BaseModel):
    """Only what changes; null clears the subtitle, the text or the image. A published brief
    keeps its `state`."""

    title: BriefTitle | None = None
    subtitle: BriefSubtitle | None = None
    description: BriefText | None = None
    image_id: uuid.UUID | None = None
    layout: BriefLayout | None = None
    state: BriefState | None = None
    publish_at: AwareDatetime | None = None


class BriefOut(BaseModel):
    id: uuid.UUID
    title: str
    subtitle: str | None
    # As typed: line breaks kept.
    description: str | None
    layout: BriefLayout
    # The upload behind `image_url`, for the edit form.
    image_id: uuid.UUID | None
    image_url: str | None
    created_by: MemberPublic
    state: BriefState
    # When a scheduled one comes out; None otherwise.
    publish_at: datetime | None
    # None until it is published.
    published_at: datetime | None
    updated_at: datetime
    # Its discussion's, as a prono's `message_count`.
    message_count: int
    # The newsroom (journalists and the editor) edits and deletes it.
    can_edit: bool


class BriefDetail(BriefOut):
    """A brief's page: its reactions too, as on a prono's (`PronoDetail`)."""

    reactions: dict[str, int]
    my_reactions: list[str]
    reactors: dict[str, list[str]]


class BriefList(BaseModel):
    items: list[BriefOut]
    next_cursor: str | None


class FrontPronoStory(BaseModel):
    """An open prono among the stories of la une."""

    type: Literal["prono"]
    published_at: datetime
    prono: FrontProno


class FrontBriefStory(BaseModel):
    """A brief among the stories of la une."""

    type: Literal["brief"]
    published_at: datetime
    brief: BriefOut


FrontStory = Annotated[FrontPronoStory | FrontBriefStory, Field(discriminator="type")]


class FrontPage(BaseModel):
    """La une, its blocks in the spec's order."""

    # The open pronos and the briefs, the most recently published first: the first one runs as
    # the headline, the next ones beside the games and in « En bref ».
    headline: FrontStory | None
    stories: list[FrontStory]
    # Every open prono the member sees, on la une or not.
    open_count: int
    # Journalists and the editor only; None for a reader.
    to_designate: list[PronoSummary] | None
    latest_results: list[LatestResult]
    # The month's first five, then the member's own line when they are not among them.
    leaderboard_top: list[LeaderboardRow]
    # "2026-11": the month of that ranking.
    leaderboard_period: str
    editor_note: str | None


# The editor's settings (US6)

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)]


class OrgPatch(BaseModel):
    title: Title | None = None
    logo: PixelImage | None = None
    background_key: str | None = None
    starting_balance: int | None = Field(default=None, ge=0)
    max_base_gain: int | None = Field(default=None, ge=0)
    early_bird_pct: int | None = Field(default=None, ge=0, le=100)
    early_bird_count: int | None = Field(default=None, ge=0)
    editor_note: Annotated[str, StringConstraints(max_length=500)] | None = None
    charter: Text | None = None

    @model_validator(mode="after")
    def _no_null_settings(self) -> Self:
        """Only the logo and the note can be removed (a removed logo gives way to the default
        one); the other settings always have a value."""
        for name in self.model_fields_set - {"logo", "editor_note"}:
            if getattr(self, name) is None:
                raise ValueError(f"{name} cannot be null")
        return self


class AccessCodeOut(BaseModel):
    access_code: str


class RoleIn(BaseModel):
    role: Role


class AdjustmentIn(BaseModel):
    amount: int
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]

    @model_validator(mode="after")
    def _not_zero(self) -> Self:
        if self.amount == 0:
            raise ValueError("an adjustment cannot be zero")
        return self


class LedgerEntryOut(BaseModel):
    id: int
    kind: str
    amount: int
    score_delta: int
    reason: str | None
    prono: PronoRef | None
    # The kind of the prono's settlement that wrote the entry (models.Settlement): its reversals
    # undo a result corrected, cancelled with the prono, or cancelled alone (« Résultat annulé »).
    settlement_kind: str | None
    created_at: datetime


class LedgerPage(BaseModel):
    items: list[LedgerEntryOut]
    next_cursor: str | None


SectionName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]


class SectionIn(BaseModel):
    name: SectionName


class SectionPatch(BaseModel):
    name: SectionName | None = None
    position: int | None = Field(default=None, ge=0)


# The collection and the press card (US7)


class CatalogItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    kind: Literal["ball", "color", "frame", "animation"]
    key: str
    name_key: str
    price: int | None
    season: str | None
    # A ball's kit variant, a colour's palette index and hex, a frame's or an animation's style.
    data: dict[str, Any]


class CatalogEntry(BaseModel):
    item: CatalogItemOut
    # This week's price: the deal's for the object on sale, else its usual price.
    price: int | None
    # Only for the deal of the week (research.md J10): its usual price, the share off, and next
    # Monday 00:00 in Paris, when it ends.
    regular_price: int | None = None
    discount_pct: int | None = None
    discount_until: datetime | None = None
    # The share off is a coupon of la roue de la fortune, not the deal: no end date then.
    coupon: bool = False
    owned: bool


class PurchaseIn(BaseModel):
    # The price the screen showed: refused with price_changed if it is no longer this week's.
    price: int | None = None


class OwnedItemOut(BaseModel):
    item: CatalogItemOut
    source: Literal["purchase", "secret_code", "wheel"]
    acquired_at: datetime


class PurchaseOut(BaseModel):
    owned_item: OwnedItemOut
    coins: int


class WeeklyCoins(BaseModel):
    """Monday's conversion: the gold laurels of that moment and the coins they became."""

    model_config = ConfigDict(from_attributes=True)

    week_start: date
    gold: int
    amount: int


class WeeklySeenIn(BaseModel):
    week_start: date


class RedeemIn(BaseModel):
    code: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]


class RedeemOut(BaseModel):
    item: CatalogItemOut


class SeasonRef(BaseModel):
    year: int
    name: Literal["spring", "summer", "autumn", "winter"]


class SeasonEndTrophy(BaseModel):
    """The trophy of a season's end: its rank, ties sharing it, and how many got one."""

    rank: int
    podium: bool
    players: int


class SeasonCoins(BaseModel):
    """A season's end: the gold laurels it ended with (engraved on the trophy when the member
    played) and the coins they became; everyone then started again from the starting balance."""

    season: SeasonRef
    gold: int
    amount: int
    trophy: SeasonEndTrophy | None


class WheelPlaque(BaseModel):
    """A gold plaque of the Scoop: its number in the newsroom and its day. `id`: its spin's, which
    the press card's showcase refers to."""

    id: uuid.UUID
    number: int
    day: date


class TrophyOut(BaseModel):
    id: uuid.UUID
    season: SeasonRef
    score: int
    rank: int
    podium: bool


class PressStats(BaseModel):
    # The green laurels: the balance, what the member can stake, as their date bar shows it.
    laurels: int
    pronos_played: int
    settled: int
    wins: int
    # Won out of settled, in percent; None before a first result.
    success_rate: int | None
    # Pronos won in a row up to the latest result, and the longest such chain (US13).
    streak: int
    best_streak: int


class ShowcaseOut(BaseModel):
    kind: Literal["item", "trophy", "plaque"]
    item: CatalogItemOut | None = None
    trophy: TrophyOut | None = None
    plaque: WheelPlaque | None = None

    @classmethod
    def of(cls, entry: dict[str, Any]) -> Self:
        return cls(
            kind=entry["kind"],
            item=CatalogItemOut.model_validate(entry["item"]) if "item" in entry else None,
            trophy=TrophyOut.model_validate(entry["trophy"]) if "trophy" in entry else None,
            plaque=WheelPlaque.model_validate(entry["plaque"]) if "plaque" in entry else None,
        )


class PressCard(MemberPublic):
    """A member's press card, as every member of the newsroom sees it."""

    card_number: str
    stats: PressStats
    trophies: list[TrophyOut]
    # The gold plaques of la roue de la fortune's Scoop.
    plaques: list[WheelPlaque] = []
    collection: list[OwnedItemOut]
    # Up to three objects, trophies or gold plaques the member chose to show.
    showcase: list[ShowcaseOut]


class PublicNewsroom(BaseModel):
    title: str
    logo: PixelImage


class PublicCard(BaseModel):
    """A press card its member made public (US15), for anyone, without an account: the card
    itself and its figures. Neither the member's id, nor their statement, bets or messages."""

    newsroom: PublicNewsroom
    pseudo: str
    avatar: PixelImage
    frame: str | None
    animation: str | None = None
    role: Role
    joined_at: datetime
    card_number: str
    stats: PressStats
    showcase: list[ShowcaseOut]


# Notifications (US8)

NotificationKind = Literal[
    "new_prono",
    "closing_soon",
    "result",
    "designation_reminder",
    "report",
    "mention",
    "discussion",
    "wordle_reminder",
    "new_brief",
]
NotificationChannel = Literal["push", "email"]


class NotificationPrefItem(BaseModel):
    type: NotificationKind
    channel: NotificationChannel
    enabled: bool


class NotificationOut(BaseModel):
    """A notification of the member: what happened, on which prono (or, for a message in its
    discussion, which brief), and whether it was read."""

    id: uuid.UUID
    type: NotificationKind
    prono_id: uuid.UUID | None
    brief_id: uuid.UUID | None = None
    # The prono's question, or the brief's title.
    question: str
    created_at: datetime
    read_at: datetime | None


class NotificationList(BaseModel):
    unread: int
    items: list[NotificationOut]


class UnreadProno(BaseModel):
    """A prono with notifications the member has not read: its state and section say under which
    filters of the list it stands."""

    prono_id: uuid.UUID
    state: PronoState
    section_id: uuid.UUID
    unread: int


class UnreadNotifications(BaseModel):
    """The bubbles of the menus: the unread notifications that still lead to a prono, counted
    beside « Pronos », then on the list's filters and on each prono."""

    total: int
    pronos: list[UnreadProno]


class NotificationReadIn(BaseModel):
    # Only the notifications about this prono, or this brief (the member opened it); all of them
    # when both are left out.
    prono_id: uuid.UUID | None = None
    brief_id: uuid.UUID | None = None


class VapidKey(BaseModel):
    """The server's public key for `pushManager.subscribe`; null when push is not set up."""

    key: str | None


def _push_service(endpoint: str) -> str:
    if not allowed_push_endpoint(endpoint):
        raise PydanticCustomError("unknown_push_service", "not a browser push service")
    return endpoint


class PushKeys(BaseModel):
    p256dh: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    auth: Annotated[str, StringConstraints(min_length=1, max_length=100)]


class PushSubscriptionIn(BaseModel):
    """What `PushSubscription.toJSON()` gives in the browser."""

    endpoint: Annotated[str, StringConstraints(max_length=2048), AfterValidator(_push_service)]
    keys: PushKeys


class PushSubscriptionOut(BaseModel):
    id: uuid.UUID


# Mini-games (US9, US10)


class RunnerTopRow(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    member: MemberPublic
    score: int
    rank: int


class RunnerStatus(BaseModel):
    week_start: date
    attempts_left: int
    my_best: int | None
    top: list[RunnerTopRow]


class PixelFindOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    member: MemberPublic
    rank: int


class PixelStatus(BaseModel):
    """`revealed`: the drawing in base64, one byte per pixel, 255 for a pixel not shown yet; the
    whole drawing and `word` once the member found it, drew it, or the game ended. Its author and
    their description are no secret, even in play."""

    puzzle_id: uuid.UUID
    size: Literal[16, 32]
    author: MemberPublic
    # The author's caption, for everyone from the start, as typed (line breaks kept); or none.
    description: str | None
    revealed: str
    revealed_count: int
    # The drawing as the newsroom sees it now, encoded as `revealed` (its first `revealed_count`
    # pixels in the reveal order, 255 for the others), when `revealed` is the whole drawing while
    # in play: on the game's page, for its author and whoever found it. Null otherwise: for a
    # player still looking, once the game ended, and on la une.
    masked: str | None
    # The main word's letters, and the spaces, hyphens and apostrophes between its words.
    letters: int
    spaces: int
    hyphens: int
    apostrophes: int
    guesses_left_today: int
    finds: list[PixelFindOut]
    found_by_me: bool
    mine: bool
    state: Literal["active", "finished"]
    word: str | None
    # Every word of the drawing, the main one first, shown as `word` is.
    words: list[str] | None
    # When an active drawing ends unless everyone finds it first, its last pixels showing then:
    # 08:00 seven days after the day it started, or sooner the end of the rule of the half or the
    # Monday 00:00 of a week without Pixel mystère. Null once finished, as the anchor.
    ends_at: datetime | None
    # The pixels show in a line from `reveal_anchor_count` at `reveal_anchor_at` to all of them
    # (`size` × `size`) at `ends_at`: `anchor + ceil((total − anchor) × elapsed / duration)`.
    # The anchor moves to the pixels showing whenever the end moves.
    reveal_anchor_at: datetime | None
    reveal_anchor_count: int | None
    # More than half of the players (the active members but the author) found, and the end came
    # forward to the first 08:00 at least 24 hours after: the countdown turns red.
    rushed: bool
    # What finding the word pays now, by the pixels shown: `50 − round(47 × shown / total)`, a
    # half rounded up, so 50 laurels with none and 3 with all of them. Null when the member
    # cannot play or the game ended.
    gain_now: int | None
    # What the drawing has paid its author so far; null for everyone else.
    author_earned: int | None
    # Once finished, when the next drawing may start: the first 12:00 at least 4 hours after its
    # end, or, when everyone found the word, after the end it had then (the rule of the half
    # applied). It starts then if one waits and Pixel mystère is on; at once if posted later.
    # Null while in play.
    next_start_at: datetime | None


class WordleTry(BaseModel):
    word: str
    # One per letter: in its place, elsewhere in the word, or not in it.
    marks: list[Literal["correct", "present", "absent"]]


class WordleStreakOut(BaseModel):
    """A member's chain of Wordle wins (« chaîne de victoires »), day after day (Paris) from their
    first game: `current` days won in a row, today only once its game is over. A day missed
    (lost, unfinished, not played) sends it back to 0 unless the joker of its stage keeps it:
    `joker` says whether that joker is still there, never below 3. The stages are the powers of
    3 (from 3 to 8, from 9 to 26…); each new one brings a joker back."""

    current: int
    joker: bool


class WordleRankingRow(BaseModel):
    """A member whose game of the day is over: `rank` among those who found the word, null for
    those who lost; `tries`, 7 for a word found at the last chance; `streak`, their chain of
    wins, the day's game counted. Never a letter of their tries."""

    model_config = ConfigDict(from_attributes=True)

    member: MemberPublic
    rank: int | None
    state: Literal["won", "lost"]
    tries: int
    streak: int
    is_me: bool


class WordleStatus(BaseModel):
    """The member's Wordle of the day (Paris). `solution` only once it is over; `laurels` and
    `streak_bonus` only once won: what the tries paid (32, 8, 6, 4, 2 and 1 laurels from the
    first try to the sixth), and what the chain of wins paid on top, the rank of its stage, the
    day's win counted (1 from 3 to 8, 2 from 9 to 26…; 0 below 3).
    `level`: the word's difficulty, the rank of its tier in the word file, from 1 (the most
    common words) to 6; null for a word of the lists written by hand. A word of level 4 or more
    gives a last chance once six tries missed: the game goes on with `tries_left` 1 and `hint`,
    the word's letters in capitals and alphabetical order, between spaces (« A I M N T » for
    « matin », « B E E L L » for « belle »); `hint` is null the rest of the time. Found at the
    seventh try, the word is a win for the chain with `laurels` and `streak_bonus` 0.
    `streak`: the member's chain of wins. `ranking`: the newsroom's active members whose game
    of the day is over, those who found the word first, from the fewest tries and, on a tie,
    the first to find; then those who lost, in the order they ended."""

    day: date
    state: Literal["playing", "won", "lost"]
    level: Annotated[int, Field(ge=1, le=6)] | None
    tries: list[WordleTry]
    tries_left: int
    hint: str | None
    laurels: int | None
    streak_bonus: int | None
    # Won with a « Wordle doublé » of la roue de la fortune: `laurels` paid twice.
    doubled: bool = False
    solution: str | None
    streak: WordleStreakOut
    ranking: list[WordleRankingRow]


class WordleGuessIn(BaseModel):
    word: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


WheelSlice = Literal[
    "laurel",
    "respin",
    "wordle_double",
    "headline",
    "coins",
    "color_coupon",
    "chest",
]
WheelPrize = Literal["volley", "frame_coupon", "animation_coupon", "scoop"]
WheelOutcome = Literal[
    "laurel",
    "respin",
    "wordle_double",
    "headline",
    "coins",
    "color_coupon",
    "chest:volley",
    "chest:frame_coupon",
    "chest:animation_coupon",
    "chest:scoop",
]


class WheelForce(BaseModel):
    """In development only (not_found anywhere else): the outcome every spin gets, chosen on the
    wheel's page, until it is set back to null and chance."""

    outcome: WheelOutcome | None


class WheelSummary(BaseModel):
    """La roue de la fortune on la une: the day's free spin still there (Paris), and the spins
    kept for later (« Deuxième édition », the chest's « Rafale », a Scoop's round on the house)."""

    free_spin: bool
    spins: int


class WheelSectorOut(BaseModel):
    """A sector of the wheel, clockwise from the pointer, as wide as its weight (per mille): one
    per slice. `drawn`: how many times the newsroom's spins stopped on it, `drawn_mine` of them
    the member's."""

    slice: WheelSlice
    weight: int
    drawn: int
    drawn_mine: int


class WheelChestOut(BaseModel):
    """A prize of the chest and its weight, out of the chest's total; how many times the
    newsroom's chests gave it, and the member's."""

    prize: WheelPrize
    weight: int
    drawn: int
    drawn_mine: int


class WheelHolder(BaseModel):
    """The member who holds the paparazzi flash: one in the newsroom at a time, the last to find
    the Scoop."""

    member_id: uuid.UUID
    pseudo: str


class WheelCouponOut(BaseModel):
    """A share off one object of a kind, kept until a purchase uses it (never with the deal of
    the week: the better of the two)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    kind: Literal["color", "frame", "animation"]
    discount_pct: int
    created_at: datetime


class WheelStatus(WheelSummary):
    next_free_at: datetime
    # Wordle wins still to pay twice.
    wordle_doubles: int
    sectors: list[WheelSectorOut]
    chest: list[WheelChestOut]
    coupons: list[WheelCouponOut]
    plaques: list[WheelPlaque]
    flash_holder: WheelHolder | None


class WheelReward(BaseModel):
    """What a spin gave: laurels, coins (also a coupon's, when the member owns its kind whole:
    `fallback`, and the Scoop's), spins kept, a Wordle to double, a coupon, a Scoop and the
    spins it gave every active member of the newsroom (`round_spins`)."""

    laurels: int = 0
    coins: int = 0
    spins: int = 0
    wordle_double: bool = False
    coupon: WheelCouponOut | None = None
    fallback: bool = False
    scoop: WheelPlaque | None = None
    round_spins: int = 0


class WheelSpinOut(BaseModel):
    """A spin: the sector the wheel stops on, the chest's prize when it stopped on the chest,
    what it gave, and the wheel afterwards."""

    sector: int
    slice: WheelSlice
    prize: WheelPrize | None
    reward: WheelReward
    status: WheelStatus


class Games(BaseModel):
    """The current week's games (`scheduled`), and each one's state: `runner` is null when the
    race is not on; out of the week's games, `pixel` is only the last drawing once finished.
    Wordle is there every day, and so is la roue de la fortune, null while FEATURE_WHEEL hides
    it."""

    scheduled: list[Game]
    runner: RunnerStatus | None
    pixel: PixelStatus | None
    wordle: WordleStatus
    wheel: WheelSummary | None


class GamesIn(BaseModel):
    """Games for a week; their order and repeats do not matter."""

    games: list[Game] = Field(max_length=len(GAMES))


class GameWeekOut(BaseModel):
    week_start: date
    games: list[Game]
    planned: bool


# Wordle's level of a newsroom: 1 Facile, 2 Normal, 3 Difficile (domain/minigames.py).
WordleLevel = Literal[1, 2, 3]


class GameSchedule(BaseModel):
    """`default`: the games of an ordinary week, from next week on. `weeks`: the current week and
    the three after it; `planned` when a week has games of its own. `wordle_level`: the level of
    the newsroom's words of the day, a change counting from tomorrow's word."""

    default: list[Game]
    weeks: list[GameWeekOut]
    wordle_level: WordleLevel


class WordleLevelIn(BaseModel):
    level: WordleLevel


# A drawing's caption, plain text: 280 characters at most once the spaces around are gone; empty,
# none (`post_puzzle`).
PixelDescription = Annotated[str, StringConstraints(strip_whitespace=True, max_length=280)]
PixelWord = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


class PixelPuzzleIn(BaseModel):
    drawing: PixelImage
    word: PixelWord
    # Other words that fit the drawing: 5 words at most with `word`, none twice.
    other_words: list[PixelWord] = Field(default_factory=list, max_length=4)
    description: PixelDescription | None = None


class PixelPuzzlePatch(BaseModel):
    """What its author changes in a drawing, the fields left out staying as they are: any of
    them while it waits, only the description once in play (`edit_puzzle`)."""

    drawing: PixelImage | None = None
    word: PixelWord | None = None
    # All the other words, in place of those before: `[]` keeps the main word only.
    other_words: list[PixelWord] | None = Field(default=None, max_length=4)
    # `null` or empty: no description any more.
    description: PixelDescription | None = None

    @model_validator(mode="after")
    def _no_null_words_nor_drawing(self) -> Self:
        """Only the description can be removed: a drawing always has its pixels and its word."""
        for name in self.model_fields_set - {"description"}:
            if getattr(self, name) is None:
                raise ValueError(f"{name} cannot be null")
        return self


class PixelQueueItem(BaseModel):
    """A drawing to come or in play, with its author; its word, drawing and description only for
    them, so that the drawings to come stay a surprise."""

    puzzle_id: uuid.UUID
    state: Literal["active", "queued"]
    size: Literal[16, 32]
    author: MemberPublic
    # As in `PixelStatus`: the main word's letters, spaces, hyphens and apostrophes.
    letters: int
    spaces: int
    hyphens: int
    apostrophes: int
    mine: bool
    word: str | None
    words: list[str] | None
    drawing: PixelImage | None
    description: str | None
    created_at: datetime


class PixelMuseumItem(BaseModel):
    """A drawing of the museum: a game over, whole, with its main word, its author's description,
    its author and how many found it."""

    puzzle_id: uuid.UUID
    size: Literal[16, 32]
    drawing: PixelImage
    word: str
    description: str | None
    author: MemberPublic
    finished_at: datetime
    found_count: int


class PixelGuessIn(BaseModel):
    word: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


class PixelGuessOut(BaseModel):
    correct: bool
    rank: int | None
    laurels: int | None
    guesses_left_today: int


class RunStarted(BaseModel):
    run_id: uuid.UUID
    seed: int


class RunFinishIn(BaseModel):
    score: int = Field(ge=0, le=1_000_000)
    duration_ms: int = Field(ge=0, le=86_400_000)


class RunFinished(BaseModel):
    score: int
    my_best: int
    rank: int | None
