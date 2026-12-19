"""What makes a prono well-formed, and when a bet is accepted (spec FR-030 to FR-044)."""

from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from decimal import Decimal
from enum import StrEnum

from sibylle.domain.lifecycle import State


class Kind(StrEnum):
    CHOICE = "choice"
    YES_NO = "yes_no"
    NUMBER = "number"
    DATE = "date"
    # « Qui… ? »: the answers are members of the newsroom, those the author picked.
    MEMBER = "member"


# The kinds bet on one of their answers (`option_id`), and settled by the correct ones.
OPTION_KINDS = (Kind.CHOICE, Kind.YES_NO, Kind.MEMBER)


YES_NO_OPTIONS = ["Oui", "Non"]
MAX_NUMBER = Decimal("1e12")
# Every new bet stakes at least this many laurels (FR-041). Bets placed before the rule with a
# stake of 0 stay as they are.
MIN_STAKE = 1
# What the bets were placed on (FR-035): once someone bet, the kind, the answers, the closing
# rule, the fixed gain, the unit and the opening stay as they are. The question can still be
# reworded, the description, the section, the link and the image changed, the closing postponed
# and the result expected at another time.
LOCKED_AFTER_BETS = ("kind", "options", "open_ended", "base_gain", "number_unit", "opens_at")


class ValidationFailed(ValueError):
    def __init__(self, fields: dict[str, str]) -> None:
        super().__init__(", ".join(f"{k}: {v}" for k, v in fields.items()))
        self.fields = fields


@dataclass
class PronoDraft:
    kind: Kind
    question: str
    base_gain: int
    options: list[str] = field(default_factory=list)
    link_url: str | None = None
    opens_at: datetime | None = None
    closes_at: datetime | None = None
    open_ended: bool = False
    result_expected_at: datetime | None = None
    number_unit: str | None = None


def locked_fields(state: State | str, bet_count: int) -> tuple[str, ...]:
    """What an edit can no longer change: nothing before the first bet, then what the bets were
    placed on. Once the bets are closed, the closing too: a relaunch reopens them."""
    if bet_count == 0:
        return ()
    if State(state) is State.CLOSED:
        return (*LOCKED_AFTER_BETS, "closes_at")
    return LOCKED_AFTER_BETS


def validate_prono(
    draft: PronoDraft,
    *,
    max_base_gain: int,
    now: datetime,
    current: PronoDraft | None = None,
    locked: Sequence[str] = (),
) -> list[str]:
    """Checks a prono before it is published or edited; returns its options. An edit after the
    first bet gives the prono as it stands (`current`) and what can no longer change
    (`locked_fields`): those keep their value, and the closing only moves later."""
    assert current is not None or not locked, "locked fields keep the current values"
    errors: dict[str, str] = {}
    question = draft.question.strip()
    if not 5 <= len(question) <= 200:
        errors["question"] = "length"
    if draft.link_url and not (
        draft.link_url.startswith("https://") and len(draft.link_url) <= 500
    ):
        errors["link_url"] = "https_only"
    # A gain kept since the bets stays, even above a ceiling lowered since.
    if "base_gain" not in locked and not 0 <= draft.base_gain <= max_base_gain:
        errors["base_gain"] = "out_of_range"

    if draft.open_ended:
        if draft.kind != Kind.DATE:
            errors["open_ended"] = "date_only"
        if draft.closes_at is not None:
            errors["closes_at"] = "open_ended"
    elif draft.closes_at is None:
        errors["closes_at"] = "missing"
    elif current is None or draft.closes_at != current.closes_at:
        # A closing kept as it is is not checked again: a closed prono's is past.
        if locked and current and current.closes_at and draft.closes_at < current.closes_at:
            errors["closes_at"] = "not_later"
        elif draft.closes_at <= now:
            errors["closes_at"] = "past"

    if draft.opens_at is not None and draft.closes_at is not None:
        if draft.opens_at >= draft.closes_at:
            errors["opens_at"] = "after_closing"
    if draft.result_expected_at is not None and draft.closes_at is not None:
        if draft.result_expected_at < draft.closes_at:
            errors["result_expected_at"] = "before_closing"

    options = [option.strip() for option in draft.options]
    if draft.kind == Kind.CHOICE:
        if (
            len(options) < 2
            or any(not 1 <= len(option) <= 80 for option in options)
            or len({option.lower() for option in options}) != len(options)
        ):
            errors["options"] = "invalid"
    elif draft.kind == Kind.YES_NO:
        options = list(YES_NO_OPTIONS)
    elif draft.kind == Kind.MEMBER:
        # The pseudos of the members picked, each one once (services.pronos): two at least.
        if len(options) < 2:
            errors["member_ids"] = "too_few"
    elif options:
        errors["options"] = "not_allowed"

    if current is not None:
        for name in locked:
            given = options if name == "options" else getattr(draft, name)
            kept = current.options if name == "options" else getattr(current, name)
            if given != kept:
                errors[name] = "locked_after_bets"

    if errors:
        raise ValidationFailed(errors)
    return options


@dataclass(frozen=True)
class Answer:
    option_id: object | None = None
    number_value: Decimal | None = None
    date_value: date | None = None


class BetRefused(Exception):
    def __init__(self, code: str, fields: dict[str, str] | None = None) -> None:
        super().__init__(code)
        self.code = code
        self.fields = fields or {}


def _check_answer(kind: Kind, answer: Answer, *, open_ended: bool, today: date) -> None:
    given = {
        "option_id": answer.option_id is not None,
        "number_value": answer.number_value is not None,
        "date_value": answer.date_value is not None,
    }
    expected = {
        Kind.CHOICE: "option_id",
        Kind.YES_NO: "option_id",
        Kind.MEMBER: "option_id",
        Kind.NUMBER: "number_value",
        Kind.DATE: "date_value",
    }[kind]
    if not given[expected] or sum(given.values()) != 1:
        raise BetRefused("validation_error", {expected: "missing"})
    if answer.number_value is not None:
        value = answer.number_value
        exponent = value.as_tuple().exponent
        if (
            not value.is_finite()
            or abs(value) >= MAX_NUMBER
            or (isinstance(exponent, int) and exponent < -2)
        ):
            raise BetRefused("validation_error", {"number_value": "invalid"})
    if answer.date_value is not None and answer.date_value <= today:
        # A date bet is on the future: strictly after the day of the bet (Paris).
        raise BetRefused("validation_error", {"date_value": "not_future"})


def rebet_from(
    *, open_ended: bool, active_bet_date: date | None, active_bet_placed_on: date | None
) -> date | None:
    """Open-ended date prono (FR-043): the first day a member may bet a new date. Their date has
    to be past, and they bet at most once a calendar month (Paris), so not before the first of
    the month after their last bet. None when no new bet will ever be allowed."""
    if not open_ended or active_bet_date is None or active_bet_placed_on is None:
        return None
    month = active_bet_placed_on.month
    next_month = date(active_bet_placed_on.year + month // 12, month % 12 + 1, 1)
    return max(active_bet_date + timedelta(days=1), next_month)


def check_bet(
    *,
    state: State,
    kind: Kind,
    open_ended: bool,
    closes_at: datetime | None,
    now: datetime,
    today: date,
    balance: int,
    stake: int,
    answer: Answer,
    has_active_bet: bool,
    active_bet_date: date | None,
    active_bet_placed_on: date | None,
) -> None:
    """Raises BetRefused unless the bet can be placed. `today` is the day in Paris."""
    if State(state) is not State.OPEN or (closes_at is not None and now >= closes_at):
        raise BetRefused("invalid_state")
    if stake < 0:
        raise BetRefused("validation_error", {"stake": "negative"})
    if stake < MIN_STAKE:
        raise BetRefused("validation_error", {"stake": "too_low"})
    if stake > balance:
        # Below one laurel (nothing left, or negative after a correction), no bet is possible.
        raise BetRefused("insufficient_balance")
    if has_active_bet:
        first_day = rebet_from(
            open_ended=open_ended,
            active_bet_date=active_bet_date,
            active_bet_placed_on=active_bet_placed_on,
        )
        if first_day is None or today < first_day:
            raise BetRefused("already_bet")
    _check_answer(Kind(kind), answer, open_ended=open_ended, today=today)


@dataclass(frozen=True)
class Bucket:
    label: str
    count: int
    stake_total: int


def _label(value: Decimal | date) -> str:
    if isinstance(value, date):
        return value.isoformat()
    return format(value.normalize(), "f")


def distribution(values: list[tuple[Decimal | date, int]], buckets: int = 6) -> list[Bucket]:
    """Number and date bets grouped for display: one bucket per value when there are few,
    otherwise `buckets` equal ranges. Each value comes with its stake."""
    if not values:
        return []
    distinct = sorted({value for value, _ in values})
    if len(distinct) <= buckets:
        return [
            Bucket(
                _label(v),
                sum(1 for value, _ in values if value == v),
                sum(stake for value, stake in values if value == v),
            )
            for v in distinct
        ]
    as_numbers = [
        (Decimal(value.toordinal()) if isinstance(value, date) else value, stake)
        for value, stake in values
    ]
    low = min(v for v, _ in as_numbers)
    high = max(v for v, _ in as_numbers)
    width = (high - low) / buckets
    result = []
    for i in range(buckets):
        start = low + width * i
        end = low + width * (i + 1)
        inside = [
            (v, s) for v, s in as_numbers if start <= v < end or (i == buckets - 1 and v == high)
        ]

        def show(x: Decimal) -> str:
            if isinstance(values[0][0], date):
                return date.fromordinal(int(x)).isoformat()
            return format(x.quantize(Decimal("0.01")).normalize(), "f")

        result.append(
            Bucket(f"{show(start)} – {show(end)}", len(inside), sum(s for _, s in inside))
        )
    return result
