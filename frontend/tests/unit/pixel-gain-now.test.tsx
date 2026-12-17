// Pixel mystère: what finding the word now would pay shows in a box on the game page, big, with
// a gold laurel in place of the word. It follows the pixels shown, worked out from the anchor and
// the end as the server does, and counts down to the minute; nothing for whoever cannot win.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { PixelStatus } from '../../src/features/games/api';
import { GainNow } from '../../src/features/games/pixel-mystere/GainNow';
import { gainAt, gainFor, shownAt } from '../../src/features/games/pixel-mystere/gain';

afterEach(cleanup);

// Monday 2 November 2026 at 12:00 (Paris), and the end of its round, Monday 9 at 08:00.
const START = new Date('2026-11-02T11:00:00Z').getTime();
const ROUND = 164 * 3_600_000;

function status(overrides: Partial<PixelStatus>): PixelStatus {
  return {
    puzzle_id: '00000000-0000-0000-0000-000000000001',
    size: 16,
    author: {
      id: '00000000-0000-0000-0000-0000000000a1',
      pseudo: 'Inès',
      avatar: { size: 16, palette: 'base-v1', pixels: '' },
      role: 'journalist',
      joined_at: '2026-10-01T08:00:00Z',
    },
    description: null,
    revealed: '',
    revealed_count: 0,
    masked: null,
    letters: 4,
    spaces: 0,
    hyphens: 0,
    apostrophes: 0,
    guesses_left_today: 3,
    finds: [],
    found_by_me: false,
    mine: false,
    state: 'active',
    word: null,
    words: null,
    ends_at: new Date(START + ROUND).toISOString(),
    reveal_anchor_at: new Date(START).toISOString(),
    reveal_anchor_count: 0,
    rushed: false,
    gain_now: 50,
    author_earned: null,
    next_start_at: null,
    ...overrides,
  };
}

describe('the gain of Pixel mystère', () => {
  it('follows the pixels, from 50 laurels with none to 3 with all of them', () => {
    expect([gainFor(0, 256), gainFor(128, 256), gainFor(37, 256), gainFor(256, 256)]).toEqual([
      50, 26, 43, 3,
    ]);
    expect([gainFor(0, 1024), gainFor(1024, 1024), gainFor(-1, 256), gainFor(300, 256)]).toEqual([
      50, 3, 50, 3,
    ]);
  });

  it('works out the pixels in a line from the anchor to the end, as the server', () => {
    const drawing = status({});
    expect(shownAt(drawing, START)).toBe(0);
    expect(shownAt(drawing, START + 1_000)).toBe(1);
    expect(shownAt(drawing, START + ROUND / 2)).toBe(128);
    expect(shownAt(drawing, START + ROUND - ROUND / 256)).toBe(255);
    expect(shownAt(drawing, START + ROUND)).toBe(256);
    expect(shownAt(drawing, START + 2 * ROUND)).toBe(256);
    expect(shownAt(drawing, START - 3_600_000)).toBe(0);
    // The end came forward on Tuesday at 15:00 (27 hours on, 43 pixels) to Thursday 08:00:
    // from those 43, never one fewer, all of them at the new end.
    const crossed = START + 27 * 3_600_000;
    const sooner = status({
      reveal_anchor_at: new Date(crossed).toISOString(),
      reveal_anchor_count: 43,
      ends_at: new Date(crossed + 41 * 3_600_000).toISOString(),
    });
    expect(shownAt(drawing, crossed)).toBe(43);
    expect(shownAt(sooner, crossed)).toBe(43);
    expect(shownAt(sooner, crossed + 24 * 3_600_000)).toBe(168);
    expect(shownAt(sooner, crossed + 41 * 3_600_000)).toBe(256);
    expect(gainAt(sooner, crossed + 41 * 3_600_000)).toBe(3);
    // Without an anchor, the figure the server sent.
    expect(gainAt(status({ reveal_anchor_at: null, gain_now: 42 }), START)).toBe(42);
  });
});

describe('GainNow', () => {
  it('shows the laurels to win now, big with a gold laurel, and counts them down', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(START);
    try {
      render(<GainNow status={status({})} />);
      const box = screen.getByRole('status', { name: 'TROUVE MAINTENANT : +50' });
      expect(box).toHaveTextContent('SI TU TROUVES MAINTENANT');
      // The figure, then the gold laurel (named « lauriers » for screen readers), not the word.
      expect(box).toHaveTextContent('+50 lauriers');
      expect(box).not.toHaveTextContent('LAURIERS');
      expect(box.querySelector('img')).toHaveAttribute(
        'src',
        expect.stringMatching(/\/laurel\.png$/),
      );
      act(() => {
        vi.advanceTimersByTime(ROUND / 2);
      });
      expect(screen.getByRole('status')).toHaveTextContent('+26 lauriers');
      act(() => {
        vi.advanceTimersByTime(ROUND / 2);
      });
      expect(screen.getByRole('status')).toHaveTextContent('+3 lauriers');
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows nothing to the author, to a finder, or once the drawing ended', () => {
    render(<GainNow status={status({ mine: true, gain_now: null })} />);
    render(<GainNow status={status({ found_by_me: true, gain_now: null })} />);
    render(<GainNow status={status({ state: 'finished', gain_now: null })} />);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByText(/SI TU TROUVES MAINTENANT/)).toBeNull();
    expect(document.querySelector('img')).toBeNull();
  });
});
