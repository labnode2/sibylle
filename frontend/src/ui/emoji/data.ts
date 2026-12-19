// The emojis of the picker, with their French names and keywords, from Emojibase (emojibase-data,
// MIT): a chunk of its own that Sibylle serves itself (principle I), loaded the first time the
// picker opens (research.md J21).

/** Emoji 15.0 (2022) at most: newer ones are still boxes or pieces on many phones. The device
 *  may draw fewer (drawnVersion); one typed with its own keyboard still goes (typedEmojis). */
export const MAX_VERSION = 15;

/** The fonts emojis are drawn with, the device's own (Firefox brings its Twemoji). */
export const EMOJI_FONTS =
  "'Twemoji Mozilla', 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";

/** An emoji of each version since 11.0 (2018), the newest first. */
const SAMPLES: [version: number, emoji: string][] = [
  [15, '🫨'],
  [14, '🫠'],
  [13.1, '😶‍🌫️'],
  [13, '🥲'],
  [12.1, '🧑‍🦰'],
  [12, '🥱'],
  [11, '🥰'],
];

/** The newest Emoji version the device draws, up to MAX_VERSION: Windows 10 stops around 12.0,
 *  a recent phone goes to 15.0. A sample of each version is drawn on a canvas in blue and then in
 *  red: a colour emoji comes out the same, an empty box or a black-and-white glyph takes the
 *  colour; a sequence the font does not join comes out wider than one emoji. Without a canvas
 *  to try (or without any colour emoji), MAX_VERSION. */
export function drawnVersion(): number {
  if (typeof OffscreenCanvas === 'undefined') return MAX_VERSION;
  const size = 24;
  const context = new OffscreenCanvas(size * 2, size * 2).getContext('2d', {
    willReadFrequently: true,
  });
  if (!context) return MAX_VERSION;
  context.font = `${size}px ${EMOJI_FONTS}`;
  context.textBaseline = 'top';
  const width = context.measureText('😀').width;
  const pixels = (emoji: string, color: string) => {
    context.clearRect(0, 0, size * 2, size * 2);
    context.fillStyle = color;
    context.fillText(emoji, 0, 0);
    return context.getImageData(0, 0, size * 2, size * 2).data;
  };
  const drawn = (emoji: string) => {
    if (context.measureText(emoji).width > width * 1.5) return false;
    const blue = pixels(emoji, '#0000ff');
    const red = pixels(emoji, '#ff0000');
    return blue.some((value) => value !== 0) && blue.every((value, i) => value === red[i]);
  };
  if (!drawn('😀')) return MAX_VERSION;
  return SAMPLES.find(([version, emoji]) => version <= MAX_VERSION && drawn(emoji))?.[0] ?? 5;
}

/** Emojibase's groups in their order, without its components (skin tones and hair alone). */
export const GROUPS = [0, 1, 3, 4, 5, 6, 7, 8, 9] as const;
export type Group = (typeof GROUPS)[number];

/** No tone (the yellow of emojis), then the five skin tones, light to dark. */
export const TONES = [0, 1, 2, 3, 4, 5] as const;
export type Tone = (typeof TONES)[number];

export interface PickerEmoji {
  emoji: string;
  label: string;
  group: Group;
  /** The label and the keywords, in lower case and without accents, for the search. */
  words: string;
  /** The emoji in each skin tone, 1 to 5, when it has them. */
  skins?: string[];
}

/** The part of an Emojibase entry the picker reads. */
export interface RawEmoji {
  emoji: string;
  label: string;
  tags?: string[];
  group?: number;
  version: number;
  skins?: { emoji: string; tone?: number | number[]; version: number }[];
}

/** Lower case, without accents: « Cœur » and « coeur », « Éclair » and « eclair » meet. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .toLowerCase();
}

/** The emojis of the picker up to `version`, without Emojibase's components. */
export function prepare(raw: RawEmoji[], version = MAX_VERSION): PickerEmoji[] {
  const emojis: PickerEmoji[] = [];
  for (const entry of raw) {
    const group = entry.group as Group | undefined;
    if (group === undefined || !GROUPS.includes(group) || entry.version > version) continue;
    const skins: string[] = [];
    for (const skin of entry.skins ?? []) {
      if (typeof skin.tone === 'number' && skin.version <= version) {
        skins[skin.tone - 1] = skin.emoji;
      }
    }
    emojis.push({
      emoji: entry.emoji,
      label: entry.label,
      group,
      words: normalize([entry.label, ...(entry.tags ?? [])].join(' ')),
      ...(skins.filter(Boolean).length === 5 && { skins }),
    });
  }
  return emojis;
}

let loading: Promise<PickerEmoji[]> | null = null;

/** Every emoji of the picker the device draws, loaded once; a failed load is tried again on the
 *  next call. */
export function loadEmojis(): Promise<PickerEmoji[]> {
  loading ??= import('emojibase-data/fr/data.json').then(
    (module) => prepare(module.default as RawEmoji[], drawnVersion()),
    (error: unknown) => {
      loading = null;
      throw error;
    },
  );
  return loading;
}

/** The emoji in a skin tone, or as it is when it has none. */
export function inTone(emoji: PickerEmoji, tone: Tone): string {
  return (tone && emoji.skins?.[tone - 1]) || emoji.emoji;
}

/** The emojis whose name or keywords hold every word of the query; those whose name holds them
 *  come first. */
export function search(emojis: PickerEmoji[], query: string): PickerEmoji[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const found = emojis.filter((e) => words.every((word) => e.words.includes(word)));
  const inName = (e: PickerEmoji) => {
    const label = normalize(e.label);
    return words.every((word) => label.includes(word));
  };
  return [...found.filter(inName), ...found.filter((e) => !inName(e))];
}

const PICTOGRAPHIC = /\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u;

/** The emojis typed or pasted in the search, with a phone's emoji keyboard: any emoji, even one
 *  the picker does not list. The server says whether it is one. */
export function typedEmojis(query: string): string[] {
  const segments = new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(query.trim());
  const emojis = [...segments].map((s) => s.segment).filter((s) => PICTOGRAPHIC.test(s));
  return [...new Set(emojis)];
}
