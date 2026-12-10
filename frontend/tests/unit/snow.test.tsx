// Card #105: the Christmas snow. Pixel flakes fall behind the pages from 1 December to 31 January,
// one pixel at a time, without catching a click or a screen reader's attention. They lie on the
// page's paper, from its top to its bottom, and go up with it as it scrolls. Without animations
// or on this device's « Neige de Noël » turned off, nothing falls. The settings offer the switch
// in the snow's season only.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import { SnowChoice } from '../../src/features/settings/SettingsPage';
import { Snow } from '../../src/ui/Snow';
import { chooseSnow, SNOW_KEY } from '../../src/ui/snow';
import {
  band,
  fall,
  fit,
  flakeCount,
  newFlake,
  PIXELS,
  snowSeason,
  spot,
  type Flake,
} from '../../src/ui/snowfall';
import styles from '../../src/ui/snow.module.css';

/** Numbers from 0 to 1 that look random but come in the same order every time. */
function series(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

describe('the season', () => {
  it('runs from 1 December to 31 January, by the device’s calendar', () => {
    expect(snowSeason(new Date(2026, 10, 30, 23, 59))).toBe(false);
    expect(snowSeason(new Date(2026, 11, 1, 0, 0))).toBe(true);
    expect(snowSeason(new Date(2026, 11, 25, 12, 0))).toBe(true);
    expect(snowSeason(new Date(2027, 0, 31, 23, 59))).toBe(true);
    expect(snowSeason(new Date(2027, 1, 1, 0, 0))).toBe(false);
    expect(snowSeason(new Date(2027, 6, 14, 12, 0))).toBe(false);
  });
});

describe('the flakes', () => {
  it('are drawn around their middle, the large ones with a heart', () => {
    expect(PIXELS.speck).toEqual({ e: [[0, 0]], h: [] });
    expect(PIXELS.cross.h).toEqual([[0, 0]]);
    expect(PIXELS.cross.e).toHaveLength(4);
    for (const { e, h } of Object.values(PIXELS)) {
      for (const [x, y] of [...e, ...h]) {
        expect(Math.abs(x)).toBeLessThanOrEqual(2);
        expect(Math.abs(y)).toBeLessThanOrEqual(2);
      }
    }
  });

  it('are about 20 on a phone’s screen, 70 on a computer’s, never more than 150', () => {
    // The canvas has a pixel for 3 × 3 px of the screen; here, pages one screen high.
    expect(flakeCount(130, 282, 282)).toBe(18);
    expect(flakeCount(427, 267, 267)).toBe(57);
    expect(flakeCount(640, 360, 360)).toBe(115);
    expect(flakeCount(1280, 720, 720)).toBe(150);
  });

  it('are as many on each screen of a longer page, never more than 1 500 on it', () => {
    expect(flakeCount(130, 846, 282)).toBe(55);
    expect(flakeCount(1280, 2160, 720)).toBe(450);
    expect(flakeCount(427, 100_000, 267)).toBe(1500);
  });

  it('fill the page at first, then come in from above it', () => {
    const random = series(7);
    const first = fit([], 100, 200, 100, random);
    expect(first).toHaveLength(10);
    expect(first.some((flake) => flake.y > 150)).toBe(true);
    expect(first.every((flake) => flake.y >= 0 && flake.y < 200)).toBe(true);
    const next = newFlake(100, -3, random);
    expect(spot(next)[1]).toBeLessThan(0);
  });

  it('come down a pixel at a time at most, and sway a pixel at a time', () => {
    const random = series(11);
    const flakes = fit([], 120, 240, 240, random);
    for (let step = 0; step < 600; step += 1) {
      const before = flakes.map((flake) => ({ flake, at: spot(flake) }));
      fall(flakes, 120, 240, random);
      before.forEach(({ flake, at: [x, y] }, n) => {
        if (flakes[n] !== flake) return; // gone past the bottom, a new one above the top
        const [nextX, nextY] = spot(flake);
        expect(nextY - y).toBeGreaterThanOrEqual(0);
        expect(nextY - y).toBeLessThanOrEqual(1);
        expect(Math.abs(nextX - x)).toBeLessThanOrEqual(1);
      });
    }
  });

  it('go past the page’s bottom and come back above its top, somewhere else', () => {
    const random = series(3);
    const low: Flake = { ...newFlake(100, 0, random), y: 203.9, speed: 0.5 };
    const flakes = [low];
    fall(flakes, 100, 200, random);
    expect(flakes[0]).not.toBe(low);
    expect(flakes[0]!.y).toBeLessThan(0);
  });

  it('come in where the page grew, and go with what it lost', () => {
    const random = series(13);
    const short = fit([], 130, 282, 282, random);
    expect(short).toHaveLength(18);
    // Its content came: three screens long, the new flakes all below the first screen, which
    // sees the same snow as before.
    const long = fit(short, 130, 846, 282, random, 282);
    expect(long).toHaveLength(55);
    expect(long.slice(0, 18)).toEqual(short);
    expect(long.slice(18).every((flake) => flake.y >= 282 && flake.y < 846)).toBe(true);
    // Back to one screen: those past its bottom go.
    const again = fit(long, 130, 282, 282, random, 846);
    expect(again.length).toBeLessThanOrEqual(18);
    expect(again.every((flake) => flake.y <= 285)).toBe(true);
  });

  it('follow the page’s width, and come back inside it', () => {
    const random = series(5);
    const wide = fit([], 400, 300, 300, random);
    expect(wide).toHaveLength(60);
    const narrow = fit(wide, 100, 300, 300, random, 300);
    expect(narrow).toHaveLength(15);
    expect(narrow.every((flake) => flake.x < 100)).toBe(true);
    expect(fit(narrow, 400, 300, 300, random, 300)).toHaveLength(60);
  });
});

describe('the canvas', () => {
  it('holds the screen’s rows and half a screen around them, and follows it before its edge', () => {
    // A phone's screen, 282 rows of the canvas, at the page's top.
    const top = band(0, 282);
    expect(top).toEqual({ top: -141, height: 564 });
    // A little lower, the same rows.
    expect(band(70, 282, top)).toBe(top);
    // Within a quarter of a screen of its bottom: around the screen again.
    expect(band(72, 282, top)).toEqual({ top: -69, height: 564 });
    // Back up, the same.
    const low = band(1000, 282, top);
    expect(low).toEqual({ top: 859, height: 564 });
    expect(band(931, 282, low)).toBe(low);
    expect(band(929, 282, low)).toEqual({ top: 788, height: 564 });
    // Another screen's height: another band.
    expect(band(1000, 300, low)).toEqual({ top: 850, height: 600 });
  });
});

// jsdom has no canvas, lays nothing out and has no ResizeObserver: stand-ins.
const drawn: number[][] = [];
let pageChanged = () => {};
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
      constructor(changed: () => void) {
        pageChanged = changed;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 24, 18, 0));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  chooseSnow(true);
  document.documentElement.classList.remove('reduce-motion');
});

const layer = () => document.querySelector(`.${styles.snow}`);

/** A phone's screen (390 × 844 px) over a page `height` px long, scrolled down by `scroll()`. */
function phone(height: number, scroll: () => number = () => 0) {
  vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(844);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390);
  const page = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({ top: -scroll() }) as DOMRect,
  );
  return page;
}

/** The flakes' pixels drawn since the `from`th, by where they are on the page, on its rows
 *  `first` to `last`, for a canvas whose top is the page's row `top`. */
function onPage(from: number, top: number, [first, last]: [number, number]): string[] {
  return drawn
    .slice(from)
    .map(([x, y]) => [x!, y! + top] as const)
    .filter(([, row]) => row >= first && row <= last)
    .map(([x, row]) => `${x},${row}`)
    .sort();
}

describe('the snow', () => {
  it('lies on the whole page, behind it, hidden from screen readers', () => {
    phone(2532);
    render(<Snow />);
    expect(layer()).toHaveAttribute('aria-hidden', 'true');
    const canvas = layer()?.querySelector('canvas');
    // The screen's 282 rows, and 141 above and below them.
    expect(canvas).toHaveStyle({ width: '390px', height: '1692px', top: '-423px' });
    expect(canvas).toHaveProperty('height', 564);
    expect(drawn.length).toBeGreaterThan(18);
  });

  it('goes up with the page as it scrolls, each flake staying where it is on it', () => {
    vi.useFakeTimers({
      toFake: ['Date', 'setTimeout', 'clearTimeout', 'requestAnimationFrame'],
    });
    vi.setSystemTime(new Date(2026, 11, 24, 18, 0));
    vi.spyOn(Math, 'random').mockImplementation(series(17));
    let scrolled = 0;
    phone(4 * 844, () => scrolled);
    render(<Snow />);
    const canvas = layer()?.querySelector('canvas');
    const first = onPage(0, -141, [300, 420]);
    expect(first.length).toBeGreaterThan(0);

    // A little down: the canvas goes up with the page by itself, nothing is drawn again.
    let count = drawn.length;
    scrolled = 150;
    fireEvent.scroll(window);
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(canvas).toHaveStyle({ top: '-423px' });
    expect(drawn).toHaveLength(count);

    // Further: the canvas comes around the screen, and the flakes it shares with the former
    // rows are drawn where they were on the page.
    scrolled = 1200;
    fireEvent.scroll(window);
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(canvas).toHaveStyle({ top: '777px' });
    expect(onPage(count, 259, [300, 420])).toEqual(first);

    // And it keeps falling there.
    count = drawn.length;
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(drawn.length).toBeGreaterThan(count);
  });

  it('snows on the part of the page that grows', () => {
    const page = phone(844);
    render(<Snow />);
    const canvas = layer()?.querySelector('canvas');
    expect(canvas).toHaveStyle({ width: '390px', height: '1692px' });
    page.mockReturnValue(3 * 844);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(360);
    const count = drawn.length;
    act(() => pageChanged());
    expect(canvas).toHaveStyle({ width: '360px', height: '1692px' });
    expect(drawn.length).toBeGreaterThan(count);
  });

  it('does not fall from February to November', () => {
    vi.setSystemTime(new Date(2027, 1, 1, 0, 0));
    render(<Snow />);
    expect(layer()).toBeNull();
  });

  it('stops without animations', async () => {
    render(<Snow />);
    expect(layer()).not.toBeNull();
    // MutationObserver tells of the class on a microtask.
    await act(async () => document.documentElement.classList.add('reduce-motion'));
    expect(layer()).toBeNull();
    await act(async () => document.documentElement.classList.remove('reduce-motion'));
    expect(layer()).not.toBeNull();
  });

  it('stops on this device when « Neige de Noël » is off, and the choice is kept', () => {
    render(<Snow />);
    act(() => chooseSnow(false));
    expect(layer()).toBeNull();
    expect(localStorage.getItem(SNOW_KEY)).toBe('off');
    act(() => chooseSnow(true));
    expect(layer()).not.toBeNull();
    expect(localStorage.getItem(SNOW_KEY)).toBeNull();
  });
});

describe('« Neige de Noël » in the settings', () => {
  it('turns the snow off and on again on this device', () => {
    render(<SnowChoice />);
    const snow = screen.getByRole('switch', { name: 'Neige de Noël' });
    expect(snow).toHaveAttribute('aria-checked', 'true');
    expect(snow).toHaveAccessibleDescription(
      "Des flocons en pixel art tombent derrière les pages jusqu'au 31 janvier. Ce choix vaut pour cet appareil.",
    );
    fireEvent.click(snow);
    expect(snow).toHaveAttribute('aria-checked', 'false');
    expect(localStorage.getItem(SNOW_KEY)).toBe('off');
    fireEvent.click(snow);
    expect(snow).toHaveAttribute('aria-checked', 'true');
  });

  it('says that no snow falls without animations', () => {
    document.documentElement.classList.add('reduce-motion');
    render(<SnowChoice />);
    const snow = screen.getByRole('switch', { name: 'Neige de Noël' });
    expect(snow).toBeDisabled();
    expect(snow).toHaveAttribute('aria-checked', 'false');
    expect(snow).toHaveAccessibleDescription(
      'Les animations sont coupées : la neige ne tombe pas.',
    );
  });

  it('is not there out of the season', () => {
    vi.setSystemTime(new Date(2027, 2, 1, 12, 0));
    render(<SnowChoice />);
    expect(screen.queryByRole('switch', { name: 'Neige de Noël' })).toBeNull();
  });
});
