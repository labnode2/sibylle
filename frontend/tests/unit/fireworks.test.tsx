// The New Year's fireworks: from 1 to 15 January, every year, a mini rocket goes up from wherever
// one clicks and bursts above it, a press held down sends one every 0.1 to 0.5 s, smaller and
// larger, leaning to the sides, and rockets go up and burst behind la une's title. Once in a
// hundred, a click's rocket goes higher and writes the year that begins, in sparkling lights. They
// catch no click and say nothing to screen readers; a press made to draw or to play, or a click
// from the keyboard, launches nothing. Without animations or on this device's « Feux d'artifice du
// Nouvel An » turned off, nothing shows. The settings offer the switch in the fireworks' days only.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import { FireworksChoice } from '../../src/features/settings/SettingsPage';
import { Masthead } from '../../src/ui/components';
import {
  advance,
  burst,
  clickBloom,
  clickRocket,
  mix,
  newYearOf,
  newYearSeason,
  pixelsOf,
  randomBloom,
  rocket,
  tones,
  type Spark,
} from '../../src/ui/fireworks';
import { ClickFireworks } from '../../src/ui/Fireworks';
import styles from '../../src/ui/fireworks.module.css';
import { chooseFireworks, FIREWORKS_KEY } from '../../src/ui/newYear';

// The ball draws on a canvas of its own: out of the way.
vi.mock('../../src/ui/CrystalBall', () => ({ CrystalBall: () => null }));
// The bursts la une's title asks for, to see that none of them writes the year.
vi.mock('../../src/ui/fireworks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/ui/fireworks')>();
  return { ...actual, randomBloom: vi.fn(actual.randomBloom) };
});

/** Numbers from 0 to 1 that look random but come in the same order every time. */
function series(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/** The sparks after `steps` steps, or once all are out. */
function run(sparks: Spark[], steps: number, random = series(1)): Spark[] {
  let now = sparks;
  for (let step = 0; step < steps && now.length > 0; step += 1) now = advance(now, random);
  return now;
}

describe('the days', () => {
  it('run from 1 to 15 January every year, by the device’s calendar', () => {
    expect(newYearSeason(new Date(2026, 11, 31, 23, 59))).toBe(false);
    expect(newYearSeason(new Date(2027, 0, 1, 0, 0))).toBe(true);
    expect(newYearSeason(new Date(2027, 0, 15, 23, 59))).toBe(true);
    expect(newYearSeason(new Date(2027, 0, 16, 0, 0))).toBe(false);
    expect(newYearSeason(new Date(2027, 6, 14, 12, 0))).toBe(false);
    expect(newYearSeason(new Date(2031, 0, 9, 12, 0))).toBe(true);
  });

  it('greet the year that begins: the next one in December, this one in January', () => {
    expect(newYearOf(new Date(2026, 11, 31, 23, 59))).toBe(2027);
    expect(newYearOf(new Date(2027, 0, 1, 0, 0))).toBe(2027);
    expect(newYearOf(new Date(2027, 0, 15, 12, 0))).toBe(2027);
  });
});

describe('the year’s burst', () => {
  it('writes the year in pixel digits, each in the next color, and stays a while', () => {
    const random = series(37);
    const sparks = burst(100, 50, { shape: 'year', radius: 20, color: 2, text: '2027' }, random);
    expect(sparks).toHaveLength(9 * (11 + 12 + 11 + 7));
    const settled = run(sparks, 30, random);
    expect(settled).toHaveLength(sparks.length);
    // Each pixel of the digits is three sparks by three, a pixel from the next.
    const rows = Array.from({ length: 5 }, () => Array.from({ length: 15 }, () => '.'));
    const colors = new Map<number, Set<number>>();
    for (const spark of settled) {
      const [x, y] = [Math.round(spark.x) - 100 + 29, Math.round(spark.y) - 50 + 9];
      expect(x % 4).toBeLessThan(3);
      expect(y % 4).toBeLessThan(3);
      const column = Math.floor(x / 4);
      rows[Math.floor(y / 4)]![column] = '#';
      const digit = Math.floor(column / 4);
      colors.set(digit, (colors.get(digit) ?? new Set()).add(spark.color));
    }
    expect(rows.map((row) => row.join(''))).toEqual([
      '###.###.###.###',
      '..#.#.#...#...#',
      '###.#.#.###...#',
      '#...#.#.#....#.',
      '###.###.###..#.',
    ]);
    expect([...colors.values()].map((set) => [...set])).toEqual([[2], [3], [4], [5]]);
    // Still there after two seconds, gone within three.
    expect(run(settled, 30, random)).toHaveLength(sparks.length);
    expect(run(settled, 60, random)).toHaveLength(0);
  });

  it('sparkles from the moment it bursts, each light on its own beat', () => {
    const random = series(59);
    let sparks = burst(100, 50, { shape: 'year', radius: 20, color: 2, text: '2027' }, random);
    const offs: Set<number>[] = [];
    // Its first two thirds of a second.
    for (let step = 0; step < 20; step += 1) {
      const off = new Set<number>();
      let bright = 0;
      sparks.forEach((spark, n) => {
        const pixels = pixelsOf(spark);
        if (pixels.length === 0) off.add(n);
        else if (pixels.at(-1)![2] === 0) bright += 1;
      });
      expect(off.size).toBeGreaterThan(sparks.length * 0.1);
      expect(off.size).toBeLessThan(sparks.length * 0.4);
      expect(bright).toBeGreaterThan(sparks.length * 0.1);
      offs.push(off);
      sparks = advance(sparks, random);
    }
    // The lights off now shine a moment later, and others go off.
    expect(offs[3]).not.toEqual(offs[0]);
  });

  it('comes once in a hundred bursts, and only when asked', () => {
    const random = series(43);
    const year = { text: '2027', chance: 1 / 100 };
    let years = 0;
    for (let n = 0; n < 5000; n += 1) {
      const bloom = randomBloom(20, random, year);
      if (bloom.shape === 'year') {
        years += 1;
        expect(bloom.text).toBe('2027');
      }
    }
    expect(years).toBeGreaterThan(25);
    expect(years).toBeLessThan(80);
    for (let n = 0; n < 500; n += 1) expect(randomBloom(20, random).shape).not.toBe('year');
  });
});

describe('a burst', () => {
  it('throws its sparks from one point, all round it, more for a larger one', () => {
    const random = series(3);
    const small = burst(50, 40, { shape: 'peony', radius: 10, color: 2 }, random);
    const large = burst(50, 40, { shape: 'peony', radius: 24, color: 2 }, random);
    expect(small.length).toBeLessThan(large.length);
    for (const spark of large) expect(spark).toMatchObject({ x: 50, y: 40, color: 2, age: 0 });
    // Every quarter has its sparks.
    const quarters = new Set(large.map((spark) => Math.sign(spark.vx) * 2 + Math.sign(spark.vy)));
    expect(quarters.size).toBe(4);
  });

  it('goes as far as its radius sideways, never farther', () => {
    for (const shape of ['peony', 'willow', 'ring'] as const) {
      const random = series(5);
      const sparks = burst(100, 100, { shape, radius: 20, color: 1 }, random);
      let widest = 0;
      let now = sparks;
      while (now.length > 0) {
        for (const spark of now) widest = Math.max(widest, Math.abs(spark.x - 100));
        now = advance(now, random);
      }
      expect(widest).toBeLessThanOrEqual(20);
      expect(widest).toBeGreaterThan(16);
    }
  });

  it('has two rings when it is a ring, the inner one half as wide', () => {
    const sparks = burst(0, 0, { shape: 'ring', radius: 20, color: 4 }, series(9));
    const speeds = sparks.map((spark) => Math.hypot(spark.vx, spark.vy));
    const fast = Math.max(...speeds);
    expect(speeds.filter((speed) => speed < fast * 0.6).length).toBe(Math.round(28 / 2));
  });

  it('falls a little, and goes out', () => {
    const random = series(7);
    const sparks = burst(100, 100, { shape: 'willow', radius: 20, color: 1 }, random);
    const later = run(sparks, 30, random);
    const lowest = Math.max(...later.map((spark) => spark.y));
    expect(lowest).toBeGreaterThan(115);
    expect(run(later, 60, random)).toHaveLength(0);
  });

  it('is gold when it weeps', () => {
    const random = series(21);
    for (let n = 0; n < 50; n += 1) {
      const bloom = randomBloom(20, random);
      expect(bloom.color).toBeGreaterThanOrEqual(1);
      expect(bloom.color).toBeLessThanOrEqual(6);
      if (bloom.shape === 'willow') expect(bloom.color).toBe(1);
    }
  });
});

describe('a rocket', () => {
  it('goes up and bursts where it stops, about where it was aimed', () => {
    const random = series(13);
    let sparks: Spark[] = [rocket(60, 50, 20, { shape: 'peony', radius: 12, color: 3 }, random)];
    let steps = 0;
    while (sparks.length === 1 && sparks[0]!.bloom) {
      const was = sparks[0]!.y;
      sparks = advance(sparks, random);
      if (sparks[0]?.bloom) expect(sparks[0].y).toBeLessThan(was);
      steps += 1;
    }
    expect(steps).toBeGreaterThan(10);
    expect(sparks.length).toBeGreaterThan(10);
    for (const spark of sparks) {
      expect(spark.bloom).toBeUndefined();
      expect(spark.color).toBe(3);
      expect(Math.abs(spark.y - 20)).toBeLessThanOrEqual(1);
    }
  });

  it('gets there in a third of a second when it is a click’s mini rocket', () => {
    const random = series(31);
    const bloom = { shape: 'ring', radius: 22, color: 5 } as const;
    let sparks: Spark[] = [rocket(100, 70, 50, bloom, random, { gravity: 0.3 })];
    let steps = 0;
    while (sparks[0]?.bloom) {
      sparks = advance(sparks, random);
      steps += 1;
    }
    // 30 steps a second.
    expect(steps).toBeGreaterThanOrEqual(9);
    expect(steps).toBeLessThanOrEqual(12);
    for (const spark of sparks) expect(Math.abs(spark.y - 50)).toBeLessThanOrEqual(1);
  });

  /** Where a rocket bursts. */
  function burstsAt(rocketSpark: Spark, random: () => number): [number, number] {
    let sparks = [rocketSpark];
    while (sparks[0]?.bloom) sparks = advance(sparks, random);
    return [sparks[0]!.x, sparks[0]!.y];
  }

  it('goes 45 to 135 px up from a click; from a held press, smaller or larger, to the sides', () => {
    const random = series(51);
    for (let n = 0; n < 100; n += 1) {
      const bloom = clickBloom(random);
      expect(bloom.radius).toBeGreaterThanOrEqual(22);
      expect(bloom.radius).toBeLessThanOrEqual(30);
      const [x, y] = burstsAt(clickRocket(100, 200, bloom, random), random);
      expect(Math.abs(x - 100)).toBeLessThanOrEqual(4);
      expect(200 - y).toBeGreaterThanOrEqual(14);
      expect(200 - y).toBeLessThanOrEqual(46);
    }
    const radii: number[] = [];
    const sides: number[] = [];
    for (let n = 0; n < 100; n += 1) {
      const bloom = clickBloom(random, undefined, true);
      radii.push(bloom.radius);
      sides.push(burstsAt(clickRocket(100, 200, bloom, random, true), random)[0] - 100);
    }
    expect(Math.min(...radii)).toBeLessThan(16);
    expect(Math.max(...radii)).toBeGreaterThan(34);
    expect(Math.min(...sides)).toBeLessThan(-8);
    expect(Math.max(...sides)).toBeGreaterThan(8);
    expect(sides.every((side) => Math.abs(side) <= 20)).toBe(true);
  });

  it('goes straight up and higher than all the others when it writes the year', () => {
    const random = series(53);
    const year = { text: '2027', chance: 1 };
    for (let n = 0; n < 50; n += 1) {
      const held = n % 2 === 0;
      const bloom = clickBloom(random, year, held);
      expect(bloom.shape).toBe('year');
      const [x, y] = burstsAt(clickRocket(100, 200, bloom, random, held), random);
      expect(Math.abs(x - 100)).toBeLessThanOrEqual(4);
      expect(200 - y).toBeGreaterThanOrEqual(54);
      expect(200 - y).toBeLessThanOrEqual(66);
    }
    // Never so high that its digits leave the screen.
    const [, top] = burstsAt(clickRocket(100, 30, clickBloom(random, year), random), random);
    expect(top).toBeGreaterThanOrEqual(11);
  });
});

describe('a spark’s pixels', () => {
  it('are its tip and an unbroken streak behind it, which shrinks as it slows', () => {
    const random = series(17);
    let sparks = burst(100, 100, { shape: 'peony', radius: 24, color: 1 }, random);
    sparks = run(sparks, 3, random);
    const fastest = sparks.reduce((a, b) =>
      Math.hypot(a.vx, a.vy) > Math.hypot(b.vx, b.vy) ? a : b,
    );
    const pixels = pixelsOf(fastest);
    expect(pixels.at(-1)).toEqual([Math.round(fastest.x), Math.round(fastest.y), 0]);
    // Each pixel of the streak touches the one before it, from the tip back.
    const line = [pixels.at(-1)!, ...pixels.slice(0, -1)];
    for (let n = 1; n < line.length; n += 1) {
      const [x0, y0] = line[n - 1]!;
      const [x1, y1] = line[n]!;
      expect(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))).toBeLessThanOrEqual(1);
    }
    expect(pixels.length).toBeGreaterThan(4);
    expect(pixelsOf(run([fastest], 15, random)[0]!).length).toBeLessThan(pixels.length);
  });

  it('pale as the spark ages, and flicker before it goes out', () => {
    const random = series(19);
    let [spark] = burst(0, 0, { shape: 'peony', radius: 20, color: 1 }, random);
    const seen: number[] = [];
    let off = 0;
    while (spark) {
      const pixels = pixelsOf(spark);
      if (pixels.length === 0) off += 1;
      else seen.push(pixels.at(-1)![2]);
      [spark] = advance([spark], random);
    }
    expect(seen[0]).toBe(0);
    expect(seen.at(-1)).toBe(3);
    expect([...seen].sort()).toEqual(seen);
    expect(off).toBeGreaterThan(0);
  });
});

/** How light a color `#rrggbb` is, from 0 to 255. */
function light(hex: string): number {
  const value = parseInt(hex.slice(1), 16);
  return 0.2126 * (value >> 16) + 0.7152 * ((value >> 8) & 255) + 0.0722 * (value & 255);
}

describe('the inks', () => {
  it('fade into the paper, from a tip that burns white on the dark one', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    const [tip, color, fading, last] = tones('#f2c230', '#10111e');
    expect(color).toBe('#f2c230');
    expect(light(tip)).toBeGreaterThan(light(color));
    expect(light(fading)).toBeLessThan(light(color));
    expect(light(last)).toBeLessThan(light(fading));
    expect(light(last)).toBeGreaterThan(light('#10111e'));
  });

  it('fade into the light paper too, from a tip a little deeper than their color', () => {
    const [tip, color, fading, last] = tones('#4a50d0', '#f3f4fa');
    expect(light(tip)).toBeLessThan(light(color));
    expect(light(fading)).toBeGreaterThan(light(color));
    expect(light(last)).toBeGreaterThan(light(fading));
    expect(light(last)).toBeLessThan(light('#f3f4fa'));
  });
});

// jsdom has no canvas, lays nothing out and has no ResizeObserver: stand-ins.
const drawn: number[][] = [];
beforeEach(() => {
  drawn.length = 0;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () =>
      ({
        fillStyle: '',
        clearRect: () => {},
        fillRect: (...args: number[]) => drawn.push(args),
      }) as unknown as CanvasRenderingContext2D,
  );
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'requestAnimationFrame'] });
  vi.setSystemTime(new Date(2027, 0, 1, 0, 30));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  chooseFireworks(true);
  document.documentElement.classList.remove('reduce-motion');
});

const overlay = () => document.querySelector(`.${styles.fireworksClicks}`);
const sky = () => document.querySelector(`.${styles.fireworksSky}`);

/** A click with the mouse at (`x`, `y`) on `target`. */
const clickAt = (target: Element, x = 300, y = 300) =>
  fireEvent.click(target, { detail: 1, clientX: x, clientY: y });

/** Some steps of the fireworks, at 30 a second. */
const steps = (count: number) =>
  act(() => {
    vi.advanceTimersByTime(count * 34);
  });

describe('the fireworks of the clicks', () => {
  function page() {
    render(
      <>
        <button type="button">Publier</button>
        <div data-fireworks="off">
          <button type="button">Sauter</button>
        </div>
        <ClickFireworks />
      </>,
    );
  }

  it('send a mini rocket up from where one clicks, which bursts above it, then go out', () => {
    vi.spyOn(Math, 'random').mockImplementation(series(29));
    page();
    expect(overlay()).toHaveAttribute('aria-hidden', 'true');
    expect(drawn).toHaveLength(0);
    clickAt(screen.getByRole('button', { name: 'Publier' }), 300, 150);
    // The mini rocket, where one clicked: 300 / 3, 150 / 3 on the canvas.
    expect(drawn).toEqual([[100, 50, 1, 1]]);
    // It goes up, leaning a little…
    steps(6);
    const rising = drawn.slice(1);
    expect(rising.every(([x]) => Math.abs(x! - 100) <= 2)).toBe(true);
    expect(Math.min(...rising.map(([, y]) => y!))).toBeLessThan(45);
    expect(rising.every(([, y]) => y! <= 50)).toBe(true);
    // …and bursts above, all round where it stopped.
    steps(20);
    const spread = drawn.slice(-200);
    expect(spread.some(([x]) => x! < 95)).toBe(true);
    expect(spread.some(([x]) => x! > 105)).toBe(true);
    expect(spread.some(([, y]) => y! < 30)).toBe(true);
    // Out within three seconds: nothing is drawn any more.
    steps(70);
    const count = drawn.length;
    steps(30);
    expect(drawn).toHaveLength(count);
  });

  /** A press of the mouse (or a finger: `pointerType: 'touch'`) at (`x`, `y`) on the screen. */
  const press = (target: Element, x: number, y: number, pointerType = 'mouse') =>
    fireEvent.pointerDown(target, {
      pointerId: 1,
      isPrimary: true,
      button: 0,
      pointerType,
      clientX: x,
      clientY: y,
    });
  const moveTo = (x: number, y: number) =>
    fireEvent.pointerMove(document, { pointerId: 1, clientX: x, clientY: y });
  const letGo = (target: Element) => fireEvent.pointerUp(target, { pointerId: 1 });
  /** Whether a pixel was drawn at (`x`, `y`) on the canvas since the `from`th. */
  const drawnAt = (x: number, y: number, from = 0) =>
    drawn.slice(from).some(([px, py]) => px === x && py === y);

  it('send one rocket for a click of the mouse, as soon as it presses', () => {
    page();
    const button = screen.getByRole('button', { name: 'Publier' });
    press(button, 300, 150);
    expect(drawn).toEqual([[100, 50, 1, 1]]);
    letGo(button);
    clickAt(button, 300, 150);
    expect(drawn).toHaveLength(1);
  });

  it('send a rocket every 0.1 to 0.5 s from where a press is held, until it lets go', () => {
    vi.spyOn(Math, 'random').mockImplementation(series(41));
    page();
    const button = screen.getByRole('button', { name: 'Publier' });
    press(button, 300, 150);
    // Held a third of a second, then on; each rocket from where the pointer is now.
    const spots = [
      [600, 450],
      [900, 450],
      [150, 600],
    ] as const;
    for (const [x, y] of spots) {
      moveTo(x, y);
      const from = drawn.length;
      steps(16);
      expect(drawnAt(x / 3, y / 3, from)).toBe(true);
    }
    // Let go: no more.
    letGo(button);
    moveTo(600, 690);
    steps(30);
    expect(drawnAt(200, 230)).toBe(false);
  });

  it('wait for a finger’s tap, and launch nothing for a finger that scrolls the page', () => {
    page();
    const button = screen.getByRole('button', { name: 'Publier' });
    press(button, 300, 150, 'touch');
    fireEvent.pointerCancel(button, { pointerId: 1 });
    steps(30);
    expect(drawn).toHaveLength(0);
    press(button, 300, 150, 'touch');
    letGo(button);
    clickAt(button, 300, 150);
    expect(drawn).toEqual([[100, 50, 1, 1]]);
  });

  it('burst nothing for a press made to play, or a click from the keyboard', () => {
    page();
    const jump = screen.getByRole('button', { name: 'Sauter' });
    press(jump, 300, 150);
    steps(20);
    letGo(jump);
    clickAt(jump);
    fireEvent.click(screen.getByRole('button', { name: 'Publier' }), { detail: 0 });
    steps(5);
    expect(drawn).toHaveLength(0);
  });

  it('do not show out of their days', () => {
    vi.setSystemTime(new Date(2027, 0, 16, 0, 0));
    page();
    expect(overlay()).toBeNull();
  });

  it('stop without animations', async () => {
    page();
    // MutationObserver tells of the class on a microtask.
    await act(async () => document.documentElement.classList.add('reduce-motion'));
    expect(overlay()).toBeNull();
    clickAt(screen.getByRole('button', { name: 'Publier' }));
    expect(drawn).toHaveLength(0);
  });

  it('stop on this device when « Feux d’artifice du Nouvel An » is off, and the choice is kept', () => {
    page();
    act(() => chooseFireworks(false));
    expect(overlay()).toBeNull();
    expect(localStorage.getItem(FIREWORKS_KEY)).toBe('off');
    act(() => chooseFireworks(true));
    expect(overlay()).not.toBeNull();
    expect(localStorage.getItem(FIREWORKS_KEY)).toBeNull();
  });
});

describe('the fireworks of la une', () => {
  it('go up and burst behind the title, hidden from screen readers', () => {
    vi.spyOn(Math, 'random').mockImplementation(series(23));
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1160);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(140);
    render(<Masthead size="large" fireworks />);
    const header = screen.getByRole('banner');
    expect(header).toContainElement(sky() as HTMLElement);
    expect(sky()).toHaveAttribute('aria-hidden', 'true');
    expect(sky()?.querySelector('canvas')).toHaveStyle({ width: '1161px', height: '141px' });
    steps(60);
    expect(drawn.length).toBeGreaterThan(100);
    // On the title's canvas, 387 × 47 of its pixels, but for the sparks that fall past its edges.
    const inside = drawn.filter(([x, y]) => x! >= 0 && x! < 387 && y! >= 0 && y! < 47);
    expect(inside.length).toBeGreaterThan(drawn.length * 0.9);
  });

  it('never write the year: only a click does', () => {
    vi.mocked(randomBloom).mockClear();
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1160);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(140);
    render(<Masthead size="large" fireworks />);
    steps(90);
    const asked = vi.mocked(randomBloom).mock.calls;
    expect(asked.length).toBeGreaterThan(3);
    expect(asked.every((call) => call[2] === undefined)).toBe(true);
  });

  it('only on la une, and not while the title is not laid out', () => {
    render(<Masthead size="large" />);
    expect(sky()).toBeNull();
    cleanup();
    render(<Masthead size="compact" fireworks />);
    expect(sky()).not.toBeNull();
    steps(60);
    expect(drawn).toHaveLength(0);
  });
});

describe('« Feux d’artifice du Nouvel An » in the settings', () => {
  it('turns the fireworks off and on again on this device', () => {
    render(<FireworksChoice />);
    const fireworks = screen.getByRole('switch', { name: "Feux d'artifice du Nouvel An" });
    expect(fireworks).toHaveAttribute('aria-checked', 'true');
    expect(fireworks).toHaveAccessibleDescription(
      "Une fusée part de chaque clic, en rafale si tu restes appuyé, et des feux éclatent au-dessus de la une, jusqu'au 15 janvier. Ce choix vaut pour cet appareil.",
    );
    fireEvent.click(fireworks);
    expect(fireworks).toHaveAttribute('aria-checked', 'false');
    expect(localStorage.getItem(FIREWORKS_KEY)).toBe('off');
    fireEvent.click(fireworks);
    expect(fireworks).toHaveAttribute('aria-checked', 'true');
  });

  it('says that nothing bursts without animations', () => {
    document.documentElement.classList.add('reduce-motion');
    render(<FireworksChoice />);
    const fireworks = screen.getByRole('switch', { name: "Feux d'artifice du Nouvel An" });
    expect(fireworks).toBeDisabled();
    expect(fireworks).toHaveAttribute('aria-checked', 'false');
    expect(fireworks).toHaveAccessibleDescription(
      "Les animations sont coupées : pas de feu d'artifice.",
    );
  });

  it('is not there out of the days', () => {
    vi.setSystemTime(new Date(2026, 11, 24, 12, 0));
    render(<FireworksChoice />);
    expect(screen.queryByRole('switch', { name: "Feux d'artifice du Nouvel An" })).toBeNull();
  });
});
