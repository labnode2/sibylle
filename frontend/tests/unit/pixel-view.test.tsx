// Whoever sees the whole Pixel mystère drawing in play, having drawn or found it, switches above it
// between « Actuel », the drawing as the others see it (`masked`), the first, and « Révélé », the
// whole drawing (card #112). The rest of the block stays the same, and the drawing's name says
// how many pixels it shows. No switch for a player still looking, nor once the game ended.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { PixelStatus } from '../../src/features/games/api';
import { PixelMysterePage } from '../../src/features/games/pixel-mystere/PixelMysterePage';

const data = { status: undefined as unknown as PixelStatus };

vi.mock('../../src/features/games/api', () => ({
  useGames: () => ({ data: { scheduled: ['pixel'] } }),
  usePixel: () => ({ data: data.status }),
  useGuess: () => ({ mutate: () => {}, isPending: false, error: null }),
  usePixelQueue: () => ({ data: [] }),
  usePostPuzzle: () => ({ mutate: () => {}, reset: () => {}, isPending: false, error: null }),
}));
vi.mock('../../src/features/orgs/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/orgs/api')>()),
  useOrg: () => ({ data: { my_membership: { role: 'journalist', unlocked_colors: [] } } }),
}));
// The drawing draws on a canvas, which jsdom does not have: it stands here as a picture with its
// name and the pixels it was given.
vi.mock('../../src/features/games/pixel-mystere/MysteryDrawing', () => ({
  MysteryDrawing: ({ label, revealed }: { label: string; revealed: string }) => (
    <span role="img" aria-label={label} data-revealed={revealed} />
  ),
}));
vi.mock('../../src/ui/PixelImage', () => ({ PixelImage: () => null }));
vi.mock('../../src/features/pixel-editor/PixelEditor', () => ({ PixelEditor: () => null }));

afterEach(cleanup);

const member = (n: number, pseudo: string) => ({
  id: `00000000-0000-0000-0000-0000000000a${n}`,
  pseudo,
  avatar: { size: 16, palette: 'base-v1', pixels: '' } as const,
  role: 'journalist' as const,
  joined_at: '2026-10-01T08:00:00Z',
});

const WHOLE = 'the-whole-drawing';
const AS_SEEN = 'as-the-newsroom-sees-it';

// As its author sees it in play: the whole drawing, and the one the others see, 43 pixels of 256.
const MINE: PixelStatus = {
  puzzle_id: '00000000-0000-0000-0000-000000000001',
  size: 16,
  author: member(1, 'Inès'),
  description: null,
  revealed: WHOLE,
  revealed_count: 43,
  masked: AS_SEEN,
  letters: 4,
  spaces: 0,
  hyphens: 0,
  apostrophes: 0,
  guesses_left_today: 0,
  finds: [{ member: member(2, 'Hugo'), rank: 1 }],
  found_by_me: false,
  mine: true,
  state: 'active',
  word: 'Café',
  words: ['Café'],
  ends_at: '2026-12-21T07:00:00Z',
  reveal_anchor_at: '2026-12-14T11:00:00Z',
  reveal_anchor_count: 0,
  rushed: false,
  gain_now: null,
  author_earned: 25,
  next_start_at: null,
};
const FOUND: PixelStatus = { ...MINE, author_earned: null, mine: false, found_by_me: true };
const LOOKING: PixelStatus = {
  ...MINE,
  revealed: AS_SEEN,
  masked: null,
  mine: false,
  word: null,
  words: null,
  guesses_left_today: 3,
  author_earned: null,
  gain_now: 42,
};

function open(status: PixelStatus) {
  data.status = status;
  render(
    <MemoryRouter initialEntries={['/o/org/jeux/pixel']}>
      <Routes>
        <Route path="/o/:orgId/jeux/pixel" element={<PixelMysterePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const drawing = () => screen.getByRole('img', { name: /^Le dessin du Pixel mystère/ });
const view = () => screen.queryByRole('group', { name: 'Dessin affiché' });

describe('PixelMysterePage: the drawing as the others see it, or whole', () => {
  it.each([
    ['its author', MINE],
    ['whoever found it', FOUND],
  ])('lets %s switch, « Actuel » first, to the whole drawing', (_, status) => {
    open(status);
    const choices = view()!;
    const current = within(choices).getByRole('button', { name: 'Actuel' });
    const revealed = within(choices).getByRole('button', { name: 'Révélé' });
    // Above the drawing, in its column.
    expect(choices.compareDocumentPosition(drawing()) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(current).toHaveAttribute('aria-pressed', 'true');
    expect(revealed).toHaveAttribute('aria-pressed', 'false');
    expect(drawing()).toHaveAttribute('data-revealed', AS_SEEN);
    expect(drawing()).toHaveAccessibleName(
      'Le dessin du Pixel mystère, 43 pixels dévoilés sur 256',
    );

    fireEvent.click(revealed);
    expect(revealed).toHaveAttribute('aria-pressed', 'true');
    expect(current).toHaveAttribute('aria-pressed', 'false');
    expect(drawing()).toHaveAttribute('data-revealed', WHOLE);
    expect(drawing()).toHaveAccessibleName(
      'Le dessin du Pixel mystère, 256 pixels dévoilés sur 256',
    );
    // The rest stays: what the newsroom sees so far, the word, who found.
    expect(screen.getByText(/43 PIXELS DÉVOILÉS SUR 256/)).toBeVisible();
    expect(screen.getByText('LE MOT : Café')).toBeVisible();
    expect(
      within(screen.getByRole('region', { name: 'ONT TROUVÉ' })).getByText('Hugo'),
    ).toBeVisible();

    fireEvent.click(current);
    expect(drawing()).toHaveAttribute('data-revealed', AS_SEEN);
  });

  it('has no switch for a player still looking', () => {
    open(LOOKING);
    expect(view()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Révélé' })).toBeNull();
    expect(drawing()).toHaveAttribute('data-revealed', AS_SEEN);
    expect(drawing()).toHaveAccessibleName(
      'Le dessin du Pixel mystère, 43 pixels dévoilés sur 256',
    );
  });

  it('has no switch once the game ended', () => {
    open({
      ...MINE,
      state: 'finished',
      masked: null,
      revealed_count: 256,
      ends_at: null,
      reveal_anchor_at: null,
      reveal_anchor_count: null,
    });
    expect(view()).toBeNull();
    expect(drawing()).toHaveAttribute('data-revealed', WHOLE);
  });
});
