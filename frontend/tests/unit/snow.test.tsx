// Card #105: the Christmas snow. Pixel flakes fall over the pages from 1 December to 31 January,
// one pixel at a time, without catching a click or a screen reader's attention. Without
// animations, on this device's « Neige de Noël » turned off, in a game or a pixel editor, nothing
// falls. The settings offer the switch in the snow's season only.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import { SnowChoice } from '../../src/features/settings/SettingsPage';
import { Snow } from '../../src/ui/Snow';
import { chooseSnow, SNOW_KEY, useNoSnow } from '../../src/ui/snow';
import {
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

  it('are about 20 on a phone, 70 on a computer, never more than 150', () => {
    // The canvas has a pixel for 3 × 3 px of the screen.
    expect(flakeCount(130, 282)).toBe(18);
    expect(flakeCount(427, 267)).toBe(57);
    expect(flakeCount(640, 360)).toBe(115);
    expect(flakeCount(1280, 720)).toBe(150);
  });

  it('fill the screen at first, then come in from above it', () => {
    const random = series(7);
    const first = Array.from({ length: 200 }, () => newFlake(100, 200, random, true));
    expect(first.some((flake) => flake.y > 150)).toBe(true);
    expect(first.every((flake) => flake.y >= 0 && flake.y < 200)).toBe(true);
    const next = newFlake(100, 200, random, false);
    expect(spot(next)[1]).toBeLessThan(0);
  });

  it('come down a pixel at a time at most, and sway a pixel at a time', () => {
    const random = series(11);
    const flakes = fit([], 120, 240, random);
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

  it('go past the bottom and come back above the top, somewhere else', () => {
    const random = series(3);
    const low: Flake = { ...newFlake(100, 200, random, true), y: 203.9, speed: 0.5 };
    const flakes = [low];
    fall(flakes, 100, 200, random);
    expect(flakes[0]).not.toBe(low);
    expect(flakes[0]!.y).toBeLessThan(0);
  });

  it('follow the screen’s size, and come back inside it', () => {
    const random = series(5);
    const wide = fit([], 400, 300, random);
    expect(wide).toHaveLength(60);
    const narrow = fit(wide, 100, 300, random);
    expect(narrow).toHaveLength(15);
    expect(narrow.every((flake) => flake.x < 100)).toBe(true);
    expect(fit(narrow, 400, 300, random)).toHaveLength(60);
  });
});

// jsdom has no canvas: a stand-in that takes the drawing.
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
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 24, 18, 0));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  chooseSnow(true);
  document.documentElement.classList.remove('reduce-motion');
});

const layer = () => document.querySelector(`.${styles.snow}`);

function KeepsSnowAway() {
  useNoSnow();
  return <p>Pixel mystère</p>;
}

describe('the snow', () => {
  it('falls over the page in its season, hidden from screen readers', () => {
    // jsdom lays nothing out: a phone's screen.
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(844);
    render(<Snow />);
    expect(layer()).toHaveAttribute('aria-hidden', 'true');
    expect(layer()?.querySelector('canvas')).not.toBeNull();
    expect(layer()?.querySelector('canvas')).toHaveStyle({ width: '390px', height: '846px' });
    expect(drawn.length).toBeGreaterThan(18);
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

  it('stops while a game or a pixel editor is on screen', () => {
    const { rerender } = render(
      <>
        <Snow />
        <KeepsSnowAway />
      </>,
    );
    expect(layer()).toBeNull();
    rerender(<Snow />);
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
    expect(snow).toHaveAccessibleDescription(/jusqu'au 31 janvier.*cet appareil\.$/);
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
