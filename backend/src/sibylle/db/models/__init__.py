"""Every model, imported here so that Alembic sees the whole schema."""

from sibylle.db.base import Base
from sibylle.db.models.accounts import Account, AuthSession, SignInAttempt
from sibylle.db.models.briefs import Brief
from sibylle.db.models.coins import CoinEntry, WeeklyDeal
from sibylle.db.models.collection import (
    CatalogItem,
    OwnedItem,
    SecretCode,
    SecretCodeRedemption,
)
from sibylle.db.models.ledger import LedgerEntry
from sibylle.db.models.minigames import (
    GameDefault,
    GameWeek,
    MinigamePayout,
    PixelFind,
    PixelGuess,
    PixelPuzzle,
    RunnerRun,
    WordleDay,
    WordleGame,
    WordleList,
)
from sibylle.db.models.notifications import Notification, NotificationPref, PushSubscription
from sibylle.db.models.orgs import Invitation, Membership, Organisation
from sibylle.db.models.pronos import (
    Bet,
    Message,
    MessageLike,
    Prono,
    PronoEvent,
    PronoOption,
    Reaction,
    Report,
    Section,
    Settlement,
)
from sibylle.db.models.seasons import Season, SeasonClosure, Trophy
from sibylle.db.models.uploads import Upload
from sibylle.db.models.wheel import WheelCoupon, WheelSpin

__all__ = [
    "SecretCodeRedemption",
    "SecretCode",
    "OwnedItem",
    "CatalogItem",
    "CoinEntry",
    "Account",
    "AuthSession",
    "Base",
    "Bet",
    "Brief",
    "GameDefault",
    "GameWeek",
    "Invitation",
    "LedgerEntry",
    "Membership",
    "Message",
    "MessageLike",
    "MinigamePayout",
    "Notification",
    "NotificationPref",
    "Organisation",
    "PixelFind",
    "PixelGuess",
    "PixelPuzzle",
    "WordleDay",
    "WordleGame",
    "WordleList",
    "Prono",
    "PronoEvent",
    "PronoOption",
    "PushSubscription",
    "Reaction",
    "Report",
    "RunnerRun",
    "Season",
    "SeasonClosure",
    "Section",
    "Settlement",
    "SignInAttempt",
    "Trophy",
    "Upload",
    "WeeklyDeal",
    "WheelCoupon",
    "WheelSpin",
]
