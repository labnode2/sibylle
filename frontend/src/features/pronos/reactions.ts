// The five quick reactions, always offered under a prono in this order: the pixel-art reactions
// of research.md J17, now plain emojis (J21), with their names. The server keeps the same list
// (backend/src/sibylle/domain/reactions.py).
export const QUICK_REACTIONS = [
  { emoji: '🎰', name: 'jackpot' },
  { emoji: '💪', name: 'yes' },
  { emoji: '🙌', name: 'enfin' },
  { emoji: '🤨', name: 'serieux' },
  { emoji: '😬', name: 'malaise' },
] as const;

/** The quick reactions first, then every other emoji given, in the order first given. */
export function shownReactions(given: Record<string, number>): string[] {
  const quick: string[] = QUICK_REACTIONS.map((reaction) => reaction.emoji);
  return [...quick, ...Object.keys(given).filter((emoji) => !quick.includes(emoji))];
}

/** The name of a quick reaction (an i18n key of `pronos`), none for another emoji. */
export function quickName(emoji: string): string | undefined {
  return QUICK_REACTIONS.find((reaction) => reaction.emoji === emoji)?.name;
}
