import pytest

from sibylle.domain.reactions import MAX_OTHER_EMOJIS, QUICK_REACTIONS, is_emoji, may_add

pytestmark = pytest.mark.unit


@pytest.mark.parametrize(
    "emoji",
    [
        *QUICK_REACTIONS,
        "❤️",
        "👍🏽",  # with a skin tone
        "👨‍👩‍👧",  # a family, joined by ZWJ
        "🇫🇷",
        "🏴󠁧󠁢󠁳󠁣󠁴󠁿",  # Scotland, with tags
        "1️⃣",
        "🙂‍↔️",  # Emoji 15.1, typed from a phone's keyboard
    ],
)
def test_any_emoji_is_a_reaction(emoji: str) -> None:
    assert is_emoji(emoji)


@pytest.mark.parametrize(
    "text",
    [
        "",
        "jackpot",  # the keys of the pixel-art reactions are gone
        "a",
        "1",
        "#",
        "👍👍",  # two emojis
        "👍 ",
        "❤",  # without its variation selector: "❤️" is the one emoji
        "🏻",  # a skin tone alone
        "‍",
    ],
)
def test_anything_else_is_not(text: str) -> None:
    assert not is_emoji(text)


def test_the_five_quick_reactions_come_from_the_pixel_art_ones() -> None:
    # « Jackpot », « Yes ! », « Enfin ! », « Sérieux ? », « Malaise » (research.md J17, J21).
    assert QUICK_REACTIONS == ("🎰", "💪", "🙌", "🤨", "😬")


def test_a_prono_holds_twenty_other_emojis_besides_the_quick_ones() -> None:
    others = [chr(0x1F600 + i) for i in range(MAX_OTHER_EMOJIS)]
    assert MAX_OTHER_EMOJIS == 20
    assert may_add("🐙", others[:-1])
    assert not may_add("🐙", others)
    # One already given takes no new place, nor does a quick one.
    assert may_add(others[0], others)
    assert may_add("🎰", others)
    assert may_add("🐙", [*others[:-1], *QUICK_REACTIONS])
