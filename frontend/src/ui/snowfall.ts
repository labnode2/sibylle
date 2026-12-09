// The Christmas snow (card #105): pixel flakes that fall over the pages from 1 December to
// 31 January. Each flake is a little drawing, one letter per pixel like the flame and the
// reactions ('.' nothing, 'e' its edge, 'h' its heart). They are drawn on a canvas three times
// smaller than the screen, which the browser enlarges without smoothing: every pixel of a flake
// is a square of 3 × 3 px, and a flake moves one such square at a time, like in an old game.
// The far flakes are single specks that drift down slowly; the near ones are larger and faster.

/** The snow's months, December and January, by the device's own calendar. */
export function snowSeason(date: Date): boolean {
  const month = date.getMonth();
  return month === 11 || month === 0;
}

/** Screen px per pixel of a flake. */
export const SCALE = 3;
/** A step of the fall: 15 a second. */
export const STEP_MS = 1000 / 15;

// prettier-ignore
const DRAWINGS = {
  speck: ['e'],
  grain: [
    'ee',
    'ee',
  ],
  cross: [
    '.e.',
    'ehe',
    '.e.',
  ],
  flake: [
    'e.e.e',
    '.ehe.',
    'ehhhe',
    '.ehe.',
    'e.e.e',
  ],
} as const;

export type Kind = keyof typeof DRAWINGS;
export type Ink = 'e' | 'h';

/** Each drawing's pixels by ink, as offsets from its middle. */
export const PIXELS: Record<Kind, Record<Ink, [number, number][]>> = Object.fromEntries(
  Object.entries(DRAWINGS).map(([kind, rows]) => {
    const half = Math.floor(rows.length / 2);
    const pixels: Record<Ink, [number, number][]> = { e: [], h: [] };
    rows.forEach((row, y) =>
      [...row].forEach((letter, x) => {
        if (letter === 'e' || letter === 'h') pixels[letter].push([x - half, y - half]);
      }),
    );
    return [kind, pixels];
  }),
) as Record<Kind, Record<Ink, [number, number][]>>;

/** From the farthest to the nearest: how many of the flakes, how many pixels they fall a step,
 *  and how far they sway from one side to the other. */
const DEPTHS: { kind: Kind; share: number; speed: [number, number]; sway: number }[] = [
  { kind: 'speck', share: 0.45, speed: [0.25, 0.4], sway: 1 },
  { kind: 'grain', share: 0.3, speed: [0.4, 0.6], sway: 1.5 },
  { kind: 'cross', share: 0.17, speed: [0.6, 0.8], sway: 2 },
  { kind: 'flake', share: 0.08, speed: [0.8, 1], sway: 2.5 },
];

export type Flake = {
  kind: Kind;
  /** Where its middle is, in pixels of the canvas; it sways around `x`. */
  x: number;
  y: number;
  speed: number;
  sway: number;
  /** Where it is in its sway, and how far that goes on each step (radians). */
  phase: number;
  pace: number;
};

type Random = () => number;

/** Pixels of the canvas per flake: about 20 flakes on a phone, 70 on a computer's screen. */
const AREA = 2000;
const MOST = 150;

export function flakeCount(width: number, height: number): number {
  return Math.min(MOST, Math.round((width * height) / AREA));
}

/** A new flake, anywhere on the canvas (when the snow starts) or just above it. */
export function newFlake(width: number, height: number, random: Random, anywhere: boolean): Flake {
  const pick = random();
  let depth = DEPTHS[DEPTHS.length - 1]!;
  let sum = 0;
  for (const candidate of DEPTHS) {
    sum += candidate.share;
    if (pick < sum) {
      depth = candidate;
      break;
    }
  }
  const [slow, fast] = depth.speed;
  return {
    kind: depth.kind,
    x: random() * width,
    y: anywhere ? random() * height : -3,
    speed: slow + random() * (fast - slow),
    sway: depth.sway * (0.5 + random() / 2),
    phase: random() * 2 * Math.PI,
    pace: 0.03 + random() * 0.05,
  };
}

/** Where a flake's middle is drawn, on the canvas's pixels. */
export function spot(flake: Flake): [number, number] {
  return [Math.round(flake.x + Math.sin(flake.phase) * flake.sway), Math.floor(flake.y)];
}

/** One step down; a flake gone past the bottom comes back above the top, somewhere else. */
export function fall(flakes: Flake[], width: number, height: number, random: Random): void {
  flakes.forEach((flake, n) => {
    flake.y += flake.speed;
    flake.phase += flake.pace;
    if (flake.y > height + 3) flakes[n] = newFlake(width, height, random, false);
  });
}

/** As many flakes as the canvas wants once it changes size: the extra ones go, new ones come
 *  anywhere, and those now past the right side come back inside it. */
export function fit(flakes: Flake[], width: number, height: number, random: Random): Flake[] {
  const count = flakeCount(width, height);
  const kept = flakes.slice(0, count);
  for (const flake of kept) {
    if (flake.x >= width) flake.x = random() * width;
  }
  while (kept.length < count) kept.push(newFlake(width, height, random, true));
  return kept;
}
