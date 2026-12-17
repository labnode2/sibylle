// The New Year's fireworks (ui/Fireworks.tsx): from 1 to 15 January, every year, a mini rocket goes
// up from wherever one clicks and bursts above it, and rockets go up and burst behind la une's
// title. Once in a hundred, a click's rocket goes higher and writes the year that begins, in
// sparkling lights. Like the snow (ui/snowfall.ts), they are drawn on a canvas three times smaller
// than the screen, which the browser enlarges without smoothing: every spark is a square of 3 × 3
// px and moves one such square at a time, like in an old game. A burst throws its sparks out from
// one point, all at once and evenly round it: they slow down, fall a little, leave a short streak
// behind them, go from a bright tip to their color and into the paper's, and flicker out.

/** The fireworks' days, 1 to 15 January every year, by the device's own calendar. */
export function newYearSeason(date: Date): boolean {
  return date.getMonth() === 0 && date.getDate() <= 15;
}

/** Screen px per pixel of a spark. */
export const SCALE = 3;
/** A step of the sparks: 30 a second. */
export const STEP_MS = 1000 / 30;
/** The fireworks' colors, --firework-1 to --firework-6 (styles/tokens.css). */
export const COLORS = 6;

/** What a spark shows as it lives: 0 its bright tip, 1 its color, 2 and 3 its color fading
 *  into the paper. */
export type Tone = 0 | 1 | 2 | 3;

/** A round burst (peony), a weeping one whose long streaks fall (willow), two rings, one inside
 *  the other (ring), or the year that begins, in pixel digits (year). */
export type Shape = 'peony' | 'willow' | 'ring' | 'year';

/** What a burst is: its shape, how far its sparks go (in pixels of the canvas), its color, 1 to
 *  `COLORS`, and for the year's, the digits it writes. */
export type Bloom = { shape: Shape; radius: number; color: number; text?: string };

export type Spark = {
  /** Where it is, in pixels of the canvas, and how far it goes on the next step. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** What is left of its speed after a step, and how much faster it falls on each. */
  drag: number;
  gravity: number;
  age: number;
  life: number;
  color: number;
  /** Where it was on its last steps, the newest first: its streak. */
  trail: [number, number][];
  length: number;
  /** A rocket's burst, once it stops going up. */
  bloom?: Bloom;
  /** Where its flicker starts: the sparks of a burst do not go out all together. */
  twinkle: number;
  /** A light of the year's digits: it sparkles all its life, on a beat of its own. */
  glitter?: boolean;
};

type Random = () => number;

/** Each shape's sparks: how many for a burst of radius 20, what is left of their speed after a
 *  step, how much faster they fall on each, how many steps they live, how many of their last
 *  spots their streak keeps, and how fast they go out, from the slowest to the fastest, as a
 *  share of the speed that reaches the radius. Slow and fast sparks together fill a round burst
 *  with rays, like the old games' fireworks; a ring's all go the same speed. The year's sparks
 *  (`yearBurst`) stop at their place in the digits, without falling, and stay there a while. */
const SHAPES: Record<
  Shape,
  {
    count: number;
    drag: number;
    gravity: number;
    life: [number, number];
    length: number;
    speed: [number, number];
  }
> = {
  peony: { count: 40, drag: 0.9, gravity: 0.03, life: [26, 34], length: 5, speed: [0.5, 1] },
  willow: { count: 30, drag: 0.91, gravity: 0.06, life: [40, 50], length: 8, speed: [0.6, 1] },
  ring: { count: 28, drag: 0.87, gravity: 0.02, life: [22, 28], length: 3, speed: [0.95, 1] },
  year: { count: 0, drag: 0.82, gravity: 0, life: [70, 80], length: 2, speed: [1, 1] },
};

/** A burst of radius 20 has the shape's sparks; a smaller one fewer, a larger one a few more. */
function sparksFor(shape: Shape, radius: number): number {
  return Math.round(SHAPES[shape].count * Math.min(1.2, Math.max(0.6, radius / 20)));
}

function spark(
  x: number,
  y: number,
  angle: number,
  speed: number,
  shape: Shape,
  color: number,
  random: Random,
): Spark {
  const { drag, gravity, life, length } = SHAPES[shape];
  return {
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    drag,
    gravity,
    age: 0,
    life: Math.round(life[0] + random() * (life[1] - life[0])),
    color,
    trail: [],
    length,
    twinkle: Math.floor(random() * 3),
  };
}

// prettier-ignore
/** The year's digits, three pixels wide and five high, '#' lit. */
const DIGITS: Record<string, readonly string[]> = {
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '.##', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '..#', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '###'],
};

/** How far apart the pixels of the year's digits are, in pixels of the canvas: each is a square
 *  of three sparks by three, a pixel from the next, like the lights of an old scoreboard. */
const CELL = 4;
const LIGHT = [0, 1, 2] as const;

/** The year that begins: the next one in December, this one in January. */
export function newYearOf(date: Date): number {
  return date.getFullYear() + (date.getMonth() === 11 ? 1 : 0);
}

/** The sparks of the year's burst, around (`x`, `y`): each flies straight to its place in the
 *  digits (with no gravity, a spark thrown at `speed` that keeps `drag` of it on every step goes
 *  `speed / (1 - drag)` far) and stays there, each digit in the next color, until they flicker
 *  out. */
function yearBurst(x: number, y: number, text: string, color: number, random: Random): Spark[] {
  const reach = 1 - SHAPES.year.drag;
  const digits = [...text].filter((digit) => digit in DIGITS);
  const width = (digits.length * 4 - 1) * CELL;
  const height = 5 * CELL;
  const sparks: Spark[] = [];
  digits.forEach((digit, n) => {
    const ink = ((color - 1 + n) % COLORS) + 1;
    DIGITS[digit]!.forEach((row, line) =>
      [...row].forEach((lit, column) => {
        if (lit !== '#') return;
        for (const across of LIGHT) {
          for (const down of LIGHT) {
            const dx = (n * 4 + column) * CELL + across - width / 2 + 1;
            const dy = line * CELL + down - height / 2 + 1;
            const spot = spark(x, y, 0, 0, 'year', ink, random);
            spot.vx = dx * reach;
            spot.vy = dy * reach;
            spot.glitter = true;
            spot.twinkle = Math.floor(random() * BEATS * BEAT);
            sparks.push(spot);
          }
        }
      }),
    );
  });
  return sparks;
}

/** The sparks of a burst at (`x`, `y`). With no gravity, a spark thrown at `speed` that keeps
 *  `drag` of it on every step goes `speed / (1 - drag)` far: the speed that reaches `radius`. */
export function burst(x: number, y: number, bloom: Bloom, random: Random): Spark[] {
  const { shape, radius, color } = bloom;
  if (shape === 'year') return yearBurst(x, y, bloom.text ?? '', color, random);
  const count = sparksFor(shape, radius);
  const reach = radius * (1 - SHAPES[shape].drag);
  const turn = random() * 2 * Math.PI;
  const sparks: Spark[] = [];
  for (let n = 0; n < count; n += 1) {
    const angle = turn + ((n + random() * 0.4) / count) * 2 * Math.PI;
    const [slow, fast] = SHAPES[shape].speed;
    const speed = reach * (slow + random() * (fast - slow));
    sparks.push(spark(x, y, angle, speed, shape, color, random));
  }
  if (shape === 'ring') {
    // The inner ring, half as wide.
    const inner = Math.round(count / 2);
    for (let n = 0; n < inner; n += 1) {
      const angle = turn + ((n + 0.5) / inner) * 2 * Math.PI;
      sparks.push(spark(x, y, angle, reach * 0.5, shape, color, random));
    }
  }
  return sparks;
}

const ROCKET_GRAVITY = 0.07;

/** A rocket going up from (`x`, `from`) to about `to`, where it bursts into `bloom`: thrown at the
 *  speed that gravity alone brings to a stop there, step by step (its steps, `v`, `v - g`,
 *  `v - 2g`… add up to `v² / 2g + v / 2`). The stronger `gravity`, the faster it goes up and
 *  stops: a click's mini rocket gets there in a third to half a second. It leans to one side or
 *  the other by up to `lean` pixels a step. */
export function rocket(
  x: number,
  from: number,
  to: number,
  bloom: Bloom,
  random: Random,
  { gravity = ROCKET_GRAVITY, lean = 0.06 }: { gravity?: number; lean?: number } = {},
): Spark {
  const rise = Math.max(1, from - to);
  return {
    x,
    y: from,
    vx: (random() * 2 - 1) * lean,
    vy: -gravity * (Math.sqrt(0.25 + (2 * rise) / gravity) - 0.5),
    drag: 1,
    gravity,
    age: 0,
    life: 120,
    color: bloom.color,
    trail: [],
    length: 5,
    bloom,
    twinkle: 0,
  };
}

/** A click's mini rocket, from where one clicks (`x`, `y` on the canvas), up 15 to 45 pixels of
 *  the canvas (45 to 135 px), in a third to half a second, leaning a little; a press held down
 *  sends them leaning further, to one side or the other. The year's goes straight up, higher than
 *  all the others, 55 to 65 pixels, and never so high that its digits leave the screen. */
export function clickRocket(
  x: number,
  y: number,
  bloom: Bloom,
  random: Random,
  held = false,
): Spark {
  const year = bloom.shape === 'year';
  const [low, high] = year ? [55, 65] : [15, 45];
  const to = Math.max(year ? 12 : 4, y - (low + random() * (high - low)));
  return rocket(x, y, to, bloom, random, { gravity: 0.3, lean: held && !year ? 1 : 0.2 });
}

/** A click's burst, 22 to 30 pixels of the canvas around; a held press's smaller and larger in
 *  turn, 12 to 38. Now and then (`year.chance`), the year (`year.text`). */
export function clickBloom(
  random: Random,
  year?: { text: string; chance: number },
  held = false,
): Bloom {
  const radius = held ? 12 + random() * 26 : 22 + random() * 8;
  return randomBloom(radius, random, year);
}

/** A burst of a shape and color picked at random: half of them round, the weeping ones gold like
 *  the real ones, and with `year`, now and then (`year.chance`) its digits (`year.text`). */
export function randomBloom(
  radius: number,
  random: Random,
  year?: { text: string; chance: number },
): Bloom {
  const color = 1 + Math.floor(random() * COLORS);
  if (year && random() < year.chance) return { shape: 'year', radius, color, text: year.text };
  const pick = random();
  const shape: Shape = pick < 0.5 ? 'peony' : pick < 0.75 ? 'willow' : 'ring';
  return { shape, radius, color: shape === 'willow' ? 1 : color };
}

/** One step: each spark moves on, slows down and falls a little; those whose life is over go, and
 *  a rocket that stops going up bursts where it is. */
export function advance(sparks: Spark[], random: Random): Spark[] {
  const next: Spark[] = [];
  for (const spark of sparks) {
    spark.trail.unshift([Math.round(spark.x), Math.round(spark.y)]);
    if (spark.trail.length > spark.length) spark.trail.length = spark.length;
    spark.x += spark.vx;
    spark.y += spark.vy;
    spark.vx *= spark.drag;
    spark.vy = spark.vy * spark.drag + spark.gravity;
    spark.age += 1;
    if (spark.bloom) {
      if (spark.vy >= -0.1 || spark.age >= spark.life) {
        next.push(...burst(Math.round(spark.x), Math.round(spark.y), spark.bloom, random));
      } else {
        next.push(spark);
      }
    } else if (spark.age < spark.life) {
      next.push(spark);
    }
  }
  return next;
}

/** The pixels from (`x0`, `y0`) to (`x1`, `y1`), the first one left out (Bresenham's line). */
function line(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const points: [number, number][] = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let error = dx + dy;
  let x = x0;
  let y = y0;
  while (x !== x1 || y !== y1) {
    const twice = 2 * error;
    if (twice >= dy) {
      error += dy;
      x += sx;
    }
    if (twice <= dx) {
      error += dx;
      y += sy;
    }
    points.push([x, y]);
  }
  return points;
}

/** How a light of the year sparkles: on beats of `BEAT` steps (a tenth of a second), one in
 *  `BEATS` off, one bright, the others in its color; each light on its own beat, so that the
 *  digits shimmer from the moment they burst. */
const BEAT = 3;
const BEATS = 4;

/** What a spark shows this step: its tip, then its streak one tone paler, and two tones paler
 *  past its first two steps, as pixels of the canvas and their tone. The streak goes before the
 *  tip reaches the palest tone, which would only blur the burst; in the last part of its life the
 *  spark flickers, one step in three off. A light of the year sparkles all its life. */
export function pixelsOf(spark: Spark): [number, number, Tone][] {
  const x = Math.round(spark.x);
  const y = Math.round(spark.y);
  let tip: Tone;
  let streak: Tone;
  if (spark.bloom) {
    // A rocket: its bright tip, and a streak of its burst's color, so that it is seen going up.
    tip = 0;
    streak = 1;
  } else if (spark.glitter) {
    const lived = spark.age / spark.life;
    const beat = Math.floor((spark.age + spark.twinkle) / BEAT) % BEATS;
    if (beat === 0) return [];
    tip = lived >= 0.9 ? 3 : lived >= 0.8 ? 2 : beat === 1 ? 0 : 1;
    streak = Math.min(3, tip + 1) as Tone;
  } else {
    const lived = spark.age / spark.life;
    if (lived >= 0.7 && (spark.age + spark.twinkle) % 3 === 0) return [];
    tip = lived < 0.15 ? 0 : lived < 0.65 ? 1 : lived < 0.85 ? 2 : 3;
    streak = Math.min(3, tip + 1) as Tone;
  }
  const pixels: [number, number, Tone][] = [];
  let [fromX, fromY] = [x, y];
  spark.trail.forEach(([toX, toY], n) => {
    const tone = n < 2 ? streak : streak + 1;
    if (tone < 3) {
      for (const [px, py] of line(fromX, fromY, toX, toY)) pixels.push([px, py, tone as Tone]);
    }
    [fromX, fromY] = [toX, toY];
  });
  pixels.push([x, y, tip]);
  return pixels;
}

/** A color `#rrggbb` as its three channels. */
function channels(hex: string): [number, number, number] {
  const value = parseInt(hex.trim().replace('#', ''), 16) || 0;
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** `a` with `share` of `b` in it, as `#rrggbb`. */
export function mix(a: string, b: string, share: number): string {
  const from = channels(a);
  const to = channels(b);
  return `#${from
    .map((channel, n) => Math.round(channel + (to[n]! - channel) * share))
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')}`;
}

/** A color's four tones on `paper`. On a dark paper the tip is near white, as a spark burns; on
 *  the light one, where white would vanish, it is the color a little deeper. Then the color
 *  fades into the paper. */
export function tones(color: string, paper: string): [string, string, string, string] {
  const [r, g, b] = channels(paper);
  const dark = 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
  return [
    dark ? mix(color, '#ffffff', 0.55) : mix(color, '#000000', 0.22),
    mix(color, '#000000', 0),
    mix(color, paper, 0.45),
    mix(color, paper, 0.72),
  ];
}
