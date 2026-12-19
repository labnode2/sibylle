// What the picker remembers on this device (localStorage): the emojis used last, and the skin
// tone chosen. Nothing goes to the server.
import { TONES, type Tone } from './data';

const RECENT_KEY = 'sibylle.emoji.recent';
const TONE_KEY = 'sibylle.emoji.tone';
export const MAX_RECENT = 16;

/** The emojis used last, the latest first. */
export function recentEmojis(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(stored)
      ? stored.filter((e): e is string => typeof e === 'string').slice(0, MAX_RECENT)
      : [];
  } catch {
    return [];
  }
}

export function rememberEmoji(emoji: string): void {
  const recent = [emoji, ...recentEmojis().filter((e) => e !== emoji)].slice(0, MAX_RECENT);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
  } catch {
    // Private browsing without storage: nothing to remember.
  }
}

export function savedTone(): Tone {
  const tone = Number(localStorage.getItem(TONE_KEY));
  return (TONES as readonly number[]).includes(tone) ? (tone as Tone) : 0;
}

export function saveTone(tone: Tone): void {
  try {
    localStorage.setItem(TONE_KEY, String(tone));
  } catch {
    // As above.
  }
}
