// « Les jeux de la semaine » on la une: a Pixel mystère found shows as the newsroom sees it,
// masked and without its word, with a blue « RÉSOLU » tag; its author sees it masked too. Whoever
// can still find it reads what finding it now would pay right after its time left, with a gold
// laurel; that time is red once the end came forward. The word's line counts its spaces, hyphens
// and apostrophes besides its letters. Today's Wordle, once found, has the same blue tag and its
// line drops « TROUVÉ AUJOURD'HUI », which the tag already says. La roue de la fortune is there
// every day, unless the server hides it (FEATURE_WHEEL).
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { Games } from '../../src/features/games/api';
import { WeeklyGames } from '../../src/features/games/WeeklyGames';

const games: { current: Games } = { current: undefined as unknown as Games };
vi.mock('../../src/features/games/api', () => ({ useGames: () => ({ data: games.current }) }));
// The crystal ball and the drawing draw on a canvas, which jsdom does not have.
vi.mock('../../src/ui/CrystalBall', () => ({ CrystalBall: () => null }));
vi.mock('../../src/features/games/pixel-mystere/MysteryDrawing', () => ({
  MysteryDrawing: ({ revealed }: { revealed: string }) => (
    <span data-testid="drawing" data-revealed={revealed} />
  ),
}));

afterEach(cleanup);

// Two pixels of 16 × 16 shown, the rest hidden (255).
const MASKED = btoa(String.fromCharCode(13, 13, ...Array<number>(254).fill(255)));

function pixel(overrides: Partial<NonNullable<Games['pixel']>>): Games {
  return {
    scheduled: ['pixel'],
    runner: null,
    wheel: { free_spin: true, spins: 0 },
    wordle: {
      day: '2026-11-16',
      state: 'playing',
      level: null,
      tries: [],
      tries_left: 6,
      hint: null,
      laurels: null,
      streak_bonus: null,
      doubled: false,
      solution: null,
      streak: { current: 0, joker: false },
      ranking: [],
    },
    pixel: {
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
      revealed: MASKED,
      revealed_count: 2,
      masked: null,
      letters: 4,
      spaces: 0,
      hyphens: 0,
      apostrophes: 0,
      guesses_left_today: 0,
      finds: [],
      found_by_me: false,
      mine: false,
      state: 'active',
      word: null,
      words: null,
      ends_at: null,
      reveal_anchor_at: null,
      reveal_anchor_count: null,
      rushed: false,
      gain_now: null,
      author_earned: null,
      next_start_at: null,
      ...overrides,
    },
  };
}

function show(state: Games) {
  games.current = state;
  render(
    <MemoryRouter>
      <WeeklyGames orgId="org" />
    </MemoryRouter>,
  );
}

describe('WeeklyGames', () => {
  it('shows a drawing found masked, with its blue tag and without its word', () => {
    show(pixel({ found_by_me: true }));
    const tag = screen.getByText('RÉSOLU');
    expect(tag).toBeVisible();
    expect(tag.className).toMatch(/chipIndigo/);
    expect(tag.className).not.toMatch(/chipInk/);
    expect(screen.getByTestId('drawing')).toHaveAttribute('data-revealed', MASKED);
    expect(screen.getByRole('link', { name: /Pixel mystère/ })).toHaveTextContent('4 LETTRES');
    expect(screen.queryByText(/LE MOT/)).toBeNull();
  });

  it('shows its author the drawing masked, without a tag', () => {
    show(pixel({ mine: true }));
    expect(screen.getByTestId('drawing')).toHaveAttribute('data-revealed', MASKED);
    expect(screen.queryByText('RÉSOLU')).toBeNull();
  });

  it('has no tag for whoever has not found yet', () => {
    show(pixel({ guesses_left_today: 3 }));
    expect(screen.queryByText('RÉSOLU')).toBeNull();
  });

  it('shows what finding the word would pay now after its time left, to the minute', () => {
    const start = new Date('2026-11-02T09:00:00Z').getTime();
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(start + 84 * 3_600_000); // half of the round, 128 pixels of 256
    try {
      show(
        pixel({
          reveal_anchor_at: new Date(start).toISOString(),
          reveal_anchor_count: 0,
          ends_at: new Date(start + 168 * 3_600_000).toISOString(),
          gain_now: 26,
        }),
      );
      const link = screen.getByRole('link', { name: /Pixel mystère/ });
      // « +26 » and a gold laurel, named for screen readers, on the line after the time left.
      expect(link).toHaveTextContent(
        '4 LETTRES · FIN DANS 3 J 12 H · +26 lauriers si tu trouves maintenant',
      );
      expect(link.querySelector('img')).toHaveAttribute(
        'src',
        expect.stringMatching(/\/laurel\.png$/),
      );
      expect(link).not.toHaveTextContent('TROUVE MAINTENANT');
      expect(screen.getByText('FIN DANS 3 J 12 H').className).not.toMatch(/gameRushed/);
      act(() => {
        vi.advanceTimersByTime(84 * 3_600_000);
      });
      expect(link).toHaveTextContent('· +3 lauriers si tu trouves maintenant');
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows the time left in red once more than half found and the end came forward', () => {
    show(pixel({ ends_at: new Date(Date.now() + 41 * 3_600_000).toISOString(), rushed: true }));
    const left = screen.getByText(/^FIN DANS 1 J 1[67] H$/);
    expect(left.className).toMatch(/gameRushed/);
    expect(screen.getByRole('link', { name: /Pixel mystère/ })).toHaveTextContent(
      /^Pixel mystère4 LETTRES · FIN DANS 1 J 1[67] H$/,
    );
  });

  it('says how many spaces, hyphens and apostrophes the word has, before its time left', () => {
    show(
      pixel({
        letters: 9,
        spaces: 1,
        ends_at: new Date(Date.now() + 41 * 3_600_000).toISOString(),
      }),
    );
    expect(screen.getByRole('link', { name: /Pixel mystère/ })).toHaveTextContent(
      /^Pixel mystère9 LETTRES ET 1 ESPACE · FIN DANS 1 J 1[67] H$/,
    );
  });

  it('shows no gain to whoever cannot play', () => {
    show(pixel({ mine: true, gain_now: null }));
    const link = screen.getByRole('link', { name: /Pixel mystère/ });
    expect(link).not.toHaveTextContent('si tu trouves maintenant');
    expect(link).not.toHaveTextContent('+');
    expect(link.querySelector('img')).toBeNull();
  });

  it('always shows Wordle, even in a week without games, and says if it was played', () => {
    const base = pixel({});
    show({ ...base, scheduled: [], pixel: null });
    expect(screen.getByRole('link', { name: /Wordle/ })).toHaveTextContent('UN MOT PAR JOUR');
    cleanup();
    show({ ...base, wordle: { ...base.wordle, state: 'won', laurels: 4 } });
    expect(screen.getByRole('link', { name: /Wordle/ })).toHaveTextContent('REVIENS DEMAIN');
  });

  it('shows la roue de la fortune every day, unless the server hides it', () => {
    const base = pixel({});
    show({ ...base, scheduled: [], pixel: null });
    expect(screen.getByRole('link', { name: /Roue de la fortune/ })).toHaveAttribute(
      'href',
      '/o/org/jeux/roue',
    );
    cleanup();
    show({ ...base, wheel: null });
    expect(screen.queryByRole('link', { name: /Roue de la fortune/ })).toBeNull();
    expect(screen.getByRole('link', { name: /Wordle/ })).toBeVisible();
  });

  it('tags the Wordle found today « RÉSOLU » like Pixel mystère, not one under way or lost', () => {
    const base = pixel({});
    show({ ...base, wordle: { ...base.wordle, state: 'won', laurels: 4 } });
    const wordle = screen.getByRole('link', { name: /Wordle/ });
    const tag = within(wordle).getByText('RÉSOLU');
    expect(tag).toBeVisible();
    expect(tag.className).toMatch(/chipIndigo/);
    expect(tag.parentElement?.className).toMatch(/gameTag/);
    // Next to the title, as on Pixel mystère; the line under it no longer says it was found.
    expect(tag.closest('[class*="gameTitle"]')).toHaveTextContent(/^WordleRÉSOLU$/);
    expect(wordle).toHaveTextContent(/RÉSOLUREVIENS DEMAIN$/);
    expect(wordle).not.toHaveTextContent('TROUVÉ');
    expect(
      within(screen.getByRole('link', { name: /Pixel mystère/ })).queryByText('RÉSOLU'),
    ).toBeNull();
    for (const state of ['playing', 'lost'] as const) {
      cleanup();
      show({ ...base, wordle: { ...base.wordle, state } });
      expect(screen.getByRole('link', { name: /Wordle/ })).toHaveTextContent(
        state === 'lost' ? 'PERDU AUJOURD' : 'UN MOT PAR JOUR',
      );
      expect(screen.queryByText('RÉSOLU')).toBeNull();
    }
  });

  it('tags both games when both are found', () => {
    const base = pixel({ found_by_me: true });
    show({ ...base, wordle: { ...base.wordle, state: 'won', laurels: 4 } });
    expect(screen.getAllByText('RÉSOLU')).toHaveLength(2);
    expect(
      within(screen.getByRole('link', { name: /Pixel mystère/ })).getByText('RÉSOLU'),
    ).toBeVisible();
    expect(within(screen.getByRole('link', { name: /Wordle/ })).getByText('RÉSOLU')).toBeVisible();
  });
});
