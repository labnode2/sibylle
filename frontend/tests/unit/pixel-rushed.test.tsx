// Pixel mystère's page once more than half of the newsroom found: the countdown turns red and a
// line under it says why its end came forward; otherwise neither. Beside the drawing, the time
// left comes first, the gain over it, and the word's shape and the pixels shown after its end's
// date (card #126).
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { PixelStatus } from '../../src/features/games/api';
import { PixelMysterePage } from '../../src/features/games/pixel-mystere/PixelMysterePage';

const pixel = { status: undefined as unknown as PixelStatus };

vi.mock('../../src/features/games/api', () => ({
  useGames: () => ({ data: { scheduled: ['pixel'] } }),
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

afterEach(cleanup);

const NOW = Date.now();

function open(rushed: boolean) {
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
    revealed_count: 43,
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
    ends_at: new Date(NOW + 41 * 3_600_000).toISOString(),
    reveal_anchor_at: new Date(NOW).toISOString(),
    reveal_anchor_count: 43,
    rushed,
    gain_now: 42,
    author_earned: null,
    next_start_at: null,
  };
  render(
    <MemoryRouter initialEntries={['/o/org/jeux/pixel']}>
      <Routes>
        <Route path="/o/:orgId/jeux/pixel" element={<PixelMysterePage />} />
      </Routes>
    </MemoryRouter>,
  );
  return screen.getByRole('timer', { name: 'Temps restant avant la fin du dessin' });
}

describe('PixelMysterePage', () => {
  it('shows a red countdown and why, once the end came forward', () => {
    const timer = open(true);
    expect(timer.firstElementChild?.className).toMatch(/danger/);
    const why = screen.getByText('PLUS DE LA MOITIÉ DE LA RÉDACTION A TROUVÉ : FIN AVANCÉE');
    expect(why.className).toMatch(/rushed/);
    // Right under the countdown, before the date of the end.
    expect(timer.nextElementSibling).toBe(why);
  });

  it('shows the time left first, then the word and the pixels shown', () => {
    const timer = open(false);
    const gain = screen.getByRole('status', { name: /^TROUVE MAINTENANT/ });
    const end = screen.getByText(/^FIN LE .*, SAUF SI TOUT LE MONDE TROUVE AVANT$/);
    const shape = screen.getByText(/^4\sLETTRES43\sPIXELS DÉVOILÉS SUR 256$/);
    const follows = (a: Element, b: Element) =>
      (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect(follows(gain, timer)).toBe(true);
    expect(follows(timer, end)).toBe(true);
    expect(follows(end, shape)).toBe(true);
    // Nothing of the column above the gain and the countdown.
    expect(gain.parentElement?.firstElementChild).toBe(gain);
  });

  it('keeps the usual countdown otherwise', () => {
    const timer = open(false);
    expect(timer.firstElementChild?.className).not.toMatch(/danger/);
    expect(screen.queryByText(/FIN AVANCÉE/)).toBeNull();
  });
});
