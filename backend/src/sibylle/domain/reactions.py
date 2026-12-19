"""Reactions to a prono: any emoji, at most once per member (research.md J21)."""

from collections.abc import Collection

from emoji import EMOJI_DATA, STATUS

# Always offered under a prono, in this order, from the five pixel-art reactions of J17:
# « Jackpot », « Yes ! », « Enfin ! », « Sérieux ? », « Malaise ». The interface keeps the same
# list (frontend/src/features/pronos/reactions.ts).
QUICK_REACTIONS: tuple[str, ...] = ("🎰", "💪", "🙌", "🤨", "😬")

# Different emojis a prono holds besides the quick ones, so that its reactions stay a row and
# not a wall (Discord's limit).
MAX_OTHER_EMOJIS = 20


def is_emoji(text: str) -> bool:
    """One emoji, as an emoji keyboard types it (fully qualified): « ❤️ » and not « ❤ », so that
    the same emoji always counts as one; a skin tone alone or a letter is none."""
    data = EMOJI_DATA.get(text)
    return data is not None and data["status"] == STATUS["fully_qualified"]


def may_add(emoji: str, given: Collection[str]) -> bool:
    """Whether `emoji` may join the emojis already `given` on a prono."""
    if emoji in given or emoji in QUICK_REACTIONS:
        return True
    return sum(1 for e in given if e not in QUICK_REACTIONS) < MAX_OTHER_EMOJIS
