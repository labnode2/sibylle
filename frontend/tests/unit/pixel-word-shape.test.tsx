// Pixel mystère tells the players more than the word's letters (card #106): how many spaces,
// hyphens and apostrophes join its words, those it has, « 9 LETTRES ET 1 ESPACE » for « la réunion »,
// without « UN MOT DE », which isn't true of several words. On the game's page and in the drawings
// waiting their turn.
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import i18n from '../../src/i18n';
import type { PixelStatus } from '../../src/features/games/api';
import { PixelMysterePage } from '../../src/features/games/pixel-mystere/PixelMysterePage';
import { wordShape, type WordShape } from '../../src/features/games/pixel-mystere/wordShape';

const data = {
  status: undefined as unknown as PixelStatus,
  queue: [] as unknown[],
};

vi.mock('../../src/features/games/api', () => ({
  useGames: () => ({ data: { scheduled: ['pixel'] } }),
  usePixel: () => ({ data: data.status }),
  useGuess: () => ({ mutate: () => {}, isPending: false, error: null }),
  usePixelQueue: () => ({ data: data.queue }),
  usePostPuzzle: () => ({ mutate: () => {}, reset: () => {}, isPending: false, error: null }),
}));
vi.mock('../../src/features/orgs/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/orgs/api')>()),
  useOrg: () => ({ data: { my_membership: { role: 'journalist', unlocked_colors: [] } } }),
}));
// The drawing and the avatars draw on a canvas, which jsdom does not have.
vi.mock('../../src/features/games/pixel-mystere/MysteryDrawing', () => ({
  MysteryDrawing: () => null,
}));
vi.mock('../../src/ui/PixelImage', () => ({ PixelImage: () => null }));

afterEach(cleanup);

const t = i18n.getFixedT('fr', 'games');
// Each number holds to its noun with a no-break space: « 2 / APOSTROPHES » never splits.
const said = (counts: WordShape) => wordShape(t, counts).replaceAll('\u00a0', ' ');
const shape = (letters: number, spaces = 0, hyphens = 0, apostrophes = 0): WordShape => ({
  letters,
  spaces,
  hyphens,
  apostrophes,
});

describe('wordShape', () => {
  it('says the letters alone for a word without spaces or signs', () => {
    expect(said(shape(4))).toBe('4 LETTRES');
  });

  it('never parts a number from its noun', () => {
    expect(wordShape(t, shape(9, 0, 2, 1))).toBe(
      '9\u00a0LETTRES, 2\u00a0TIRETS ET 1\u00a0APOSTROPHE',
    );
  });

  it('adds the number of spaces, hyphens and apostrophes the word has', () => {
    expect(said(shape(9, 1))).toBe('9 LETTRES ET 1 ESPACE');
    expect(said(shape(12, 0, 1))).toBe('12 LETTRES ET 1 TIRET');
    expect(said(shape(10, 0, 0, 1))).toBe('10 LETTRES ET 1 APOSTROPHE');
    expect(said(shape(9, 0, 2, 1))).toBe('9 LETTRES, 2 TIRETS ET 1 APOSTROPHE');
    expect(said(shape(15, 2, 2, 2))).toBe('15 LETTRES, 2 ESPACES, 2 TIRETS ET 2 APOSTROPHES');
  });
});

describe('PixelMysterePage', () => {
  it('says the spaces, hyphens and apostrophes of the word and of those waiting', () => {
    data.status = {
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
      revealed_count: 43,
      masked: null,
      ...shape(9, 1),
      guesses_left_today: 3,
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
      gain_now: 42,
      author_earned: null,
      next_start_at: null,
    };
    const item = {
      state: 'queued',
      author: data.status.author,
      mine: false,
      word: null,
      words: null,
      drawing: null,
      created_at: '',
    };
    data.queue = [
      { ...item, puzzle_id: 'b', size: 16, ...shape(9, 1) },
      { ...item, puzzle_id: 'c', size: 32, ...shape(9, 0, 2, 1) },
    ];
    render(
      <MemoryRouter initialEntries={['/o/org/jeux/pixel']}>
        <Routes>
          <Route path="/o/:orgId/jeux/pixel" element={<PixelMysterePage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText(/^9 LETTRES ET 1 ESPACE/)).toBeVisible();
    expect(screen.queryByText(/UN MOT/)).toBeNull();
    expect(screen.getByText('EN ATTENTE · 16 × 16 · 9 LETTRES ET 1 ESPACE')).toBeVisible();
    expect(
      screen.getByText('EN ATTENTE · 32 × 32 · 9 LETTRES, 2 TIRETS ET 1 APOSTROPHE'),
    ).toBeVisible();
  });
});
