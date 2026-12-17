// Pixel mystère's page once the game ended: it says when the next drawing starts (after the end
// the drawing had, even when everyone found it sooner); once that time is past, that the next one
// starts as soon as it is posted; nothing in a week without Pixel mystère.
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { PixelStatus } from '../../src/features/games/api';
import { PixelMysterePage } from '../../src/features/games/pixel-mystere/PixelMysterePage';

const games = { scheduled: ['pixel'] };
const pixel = { status: undefined as unknown as PixelStatus };

vi.mock('../../src/features/games/api', () => ({
  useGames: () => ({ data: games }),
  usePixel: () => ({ data: pixel.status }),
  useGuess: () => ({ mutate: () => {}, isPending: false, error: null }),
  usePixelQueue: () => ({ data: [] }),
  usePostPuzzle: () => ({ mutate: () => {}, reset: () => {}, isPending: false, error: null }),
}));
vi.mock('../../src/features/orgs/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/orgs/api')>()),
  useOrg: () => ({ data: { my_membership: { role: 'reader', unlocked_colors: [] } } }),
}));
// The drawing and the avatars draw on a canvas, which jsdom does not have.
vi.mock('../../src/features/games/pixel-mystere/MysteryDrawing', () => ({
  MysteryDrawing: () => null,
}));
vi.mock('../../src/ui/PixelImage', () => ({ PixelImage: () => null }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  games.scheduled = ['pixel'];
});

function open(nextStartAt: string | null) {
  pixel.status = {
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
    revealed_count: 256,
    masked: null,
    letters: 4,
    spaces: 0,
    hyphens: 0,
    apostrophes: 0,
    guesses_left_today: 0,
    finds: [],
    found_by_me: true,
    mine: false,
    state: 'finished',
    word: 'Café',
    words: ['Café'],
    ends_at: null,
    reveal_anchor_at: null,
    reveal_anchor_count: null,
    rushed: false,
    gain_now: null,
    author_earned: null,
    next_start_at: nextStartAt,
  };
  render(
    <MemoryRouter initialEntries={['/o/org/jeux/pixel']}>
      <Routes>
        <Route path="/o/:orgId/jeux/pixel" element={<PixelMysterePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PixelMysterePage once the game ended', () => {
  it('gives the day and hour the next drawing starts', () => {
    // Found by everyone on Monday 7 December at 10:00: the next one waits for Wednesday 12:00.
    vi.useFakeTimers({ now: new Date('2026-12-07T09:00:00Z'), toFake: ['Date'] });
    open('2026-12-09T11:00:00Z');
    expect(
      screen.getByText('Partie terminée : le prochain dessin démarre mercredi 9 décembre à 12:00.'),
    ).toBeTruthy();
  });

  it('says the next one starts as soon as it is posted once that time is past', () => {
    vi.useFakeTimers({ now: new Date('2026-12-09T11:30:00Z'), toFake: ['Date'] });
    open('2026-12-09T11:00:00Z');
    expect(
      screen.getByText("Partie terminée : le prochain dessin démarre dès qu'il est déposé."),
    ).toBeTruthy();
  });

  it('says nothing of the next one in a week without Pixel mystère', () => {
    games.scheduled = ['runner'];
    open('2026-12-09T11:00:00Z');
    expect(screen.queryByText(/^Partie terminée/)).toBeNull();
  });
});
