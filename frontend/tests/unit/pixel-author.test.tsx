// Pixel mystère says who drew each drawing (card #111), no secret even in play: under the drawing,
// on a plaque as in a museum (a region « AUTEUR » for screen readers), the avatar in the frame of
// the author's press card and the pseudo; in « Dessins déposés », « Par <pseudo> »
// with the avatar, one's own still « « mot », par toi ». The drawing in play shows above, not in
// that list. From top to bottom: the drawing and who found it, the way into the museum, the
// drawings waiting their turn, then « Déposer un dessin ».
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { PixelStatus } from '../../src/features/games/api';
import { PixelMysterePage } from '../../src/features/games/pixel-mystere/PixelMysterePage';

const data = {
  status: undefined as unknown as PixelStatus,
  queue: [] as unknown[],
  role: 'journalist',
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
  useOrg: () => ({ data: { my_membership: { role: data.role, unlocked_colors: [] } } }),
}));
// The drawing and the avatars draw on a canvas, which jsdom does not have: the drawing stands here
// as a picture with its name, an avatar as a mark of its size and its pixels.
vi.mock('../../src/features/games/pixel-mystere/MysteryDrawing', () => ({
  MysteryDrawing: ({ label }: { label: string }) => <span role="img" aria-label={label} />,
}));
vi.mock('../../src/ui/PixelImage', () => ({
  PixelImage: ({ image, size }: { image: { pixels: string }; size: number }) => (
    <i data-testid={`pixel-image-${size}`} data-pixels={image.pixels} />
  ),
}));
// The editor draws on a canvas too.
vi.mock('../../src/features/pixel-editor/PixelEditor', () => ({ PixelEditor: () => null }));

afterEach(() => {
  cleanup();
  data.role = 'journalist';
});

const image = (pixels: string) => ({ size: 16, palette: 'base-v1', pixels }) as const;
const member = (n: number, pseudo: string) => ({
  id: `00000000-0000-0000-0000-0000000000a${n}`,
  pseudo,
  avatar: image(`avatar-${pseudo}`),
  role: 'journalist' as const,
  joined_at: '2026-10-01T08:00:00Z',
});
const INES = member(1, 'Inès');
const HUGO = member(2, 'Hugo');
const SAM = member(3, 'Sam');

const ACTIVE: PixelStatus = {
  puzzle_id: '00000000-0000-0000-0000-000000000001',
  size: 16,
  author: INES,
  description: null,
  revealed: '',
  revealed_count: 43,
  masked: null,
  letters: 9,
  spaces: 1,
  hyphens: 0,
  apostrophes: 0,
  guesses_left_today: 3,
  finds: [{ member: HUGO, rank: 1 }],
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

const ITEM = {
  letters: 4,
  spaces: 0,
  hyphens: 0,
  apostrophes: 0,
  mine: false,
  word: null,
  words: null,
  drawing: null,
  created_at: '',
};
// As the server sends them: the drawing in play first, by Inès, then those waiting, one by Hugo
// and one of mine.
const QUEUE = [
  { ...ITEM, puzzle_id: 'a', state: 'active', size: 16, author: INES },
  { ...ITEM, puzzle_id: 'b', state: 'queued', size: 32, author: HUGO },
  {
    ...ITEM,
    puzzle_id: 'c',
    state: 'queued',
    size: 16,
    author: SAM,
    mine: true,
    word: 'Laurier',
    words: ['Laurier'],
    drawing: image('mine'),
  },
];

function open(status: PixelStatus | null, queue: unknown[] = QUEUE) {
  data.status = status as PixelStatus;
  data.queue = queue;
  render(
    <MemoryRouter initialEntries={['/o/org/jeux/pixel']}>
      <Routes>
        <Route path="/o/:orgId/jeux/pixel" element={<PixelMysterePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const follows = (first: Element, second: Element) =>
  Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('PixelMysterePage: who drew it', () => {
  it('says under the drawing who drew it, with their avatar, even while in play', () => {
    open(ACTIVE);
    const drawing = screen.getByRole('img', { name: /pixels dévoilés sur 256/ });
    const author = screen.getByRole('region', { name: 'AUTEUR' });
    expect(within(author).getByText('Inès')).toBeVisible();
    const avatar = within(author).getByTestId('pixel-image-48');
    expect(avatar).toHaveAttribute('data-pixels', 'avatar-Inès');
    // No title to read on screen: the plaque says it.
    expect(within(author).getByRole('heading', { name: 'AUTEUR' })).toHaveClass('visually-hidden');
    // Right under the drawing, in its column, before what to know and do beside it.
    expect(drawing.parentElement).toBe(author.parentElement);
    expect(follows(drawing, author)).toBe(true);
    const finds = screen.getByRole('region', { name: 'ONT TROUVÉ' });
    expect(author.contains(finds)).toBe(false);
    expect(follows(author, finds)).toBe(true);
    expect(within(finds).getByText('Hugo')).toBeVisible();
  });

  it('says in the drawings waiting who drew each, but the word of my own only', () => {
    open(ACTIVE);
    const queue = screen.getByRole('region', { name: 'DESSINS DÉPOSÉS' });
    const [hugo, mine] = within(queue).getAllByRole('listitem') as [HTMLElement, HTMLElement];
    expect(hugo).toHaveTextContent('EN ATTENTE · 32 × 32 · 4 LETTRES');
    expect(within(hugo).getByText('Par Hugo')).toBeVisible();
    expect(within(hugo).getByTestId('pixel-image-24')).toHaveAttribute(
      'data-pixels',
      'avatar-Hugo',
    );
    expect(within(mine).getByText('« Laurier », par toi')).toBeVisible();
    expect(within(mine).getByTestId('pixel-image-32')).toHaveAttribute('data-pixels', 'mine');
    expect(within(mine).queryByText(/^Par /)).toBeNull();
    expect(screen.queryByText(/autre journaliste/)).toBeNull();
  });

  it('leaves the drawing in play out of the drawings waiting, which it shows above', () => {
    open(ACTIVE);
    const queue = screen.getByRole('region', { name: 'DESSINS DÉPOSÉS' });
    expect(within(queue).getAllByRole('listitem')).toHaveLength(2);
    expect(within(queue).queryByText(/EN COURS/)).toBeNull();
    expect(within(queue).queryByText('Par Inès')).toBeNull();
    cleanup();

    // With none waiting, no list at all.
    open(ACTIVE, QUEUE.slice(0, 1));
    expect(screen.queryByRole('region', { name: 'DESSINS DÉPOSÉS' })).toBeNull();
    expect(screen.getByRole('region', { name: 'DÉPOSER UN DESSIN' })).toBeVisible();
  });

  it('goes down from the drawing to the museum, the drawings waiting, then posting one', () => {
    open(ACTIVE);
    const finds = screen.getByRole('region', { name: 'ONT TROUVÉ' });
    const museum = screen.getByRole('link', { name: /^Le musée/ });
    const queue = screen.getByRole('region', { name: 'DESSINS DÉPOSÉS' });
    const post = screen.getByRole('region', { name: 'DÉPOSER UN DESSIN' });
    expect(follows(screen.getByText(/^Un dessin se dévoile/), finds)).toBe(true);
    expect(follows(finds, museum)).toBe(true);
    expect(follows(museum, queue)).toBe(true);
    expect(follows(queue, post)).toBe(true);
    // Posting comes last, its button included, and the queue is no longer inside it.
    expect(post.contains(queue)).toBe(false);
    expect(follows(queue, screen.getByRole('button', { name: 'Dessiner un Pixel mystère' }))).toBe(
      true,
    );
  });

  it('keeps the museum under the note when no drawing is under way', () => {
    open(null, []);
    const none = screen.getByText('Pas de Pixel mystère en cours.');
    const museum = screen.getByRole('link', { name: /^Le musée/ });
    expect(follows(none, museum)).toBe(true);
    expect(follows(museum, screen.getByRole('region', { name: 'DÉPOSER UN DESSIN' }))).toBe(true);
  });

  it('puts the avatar in the frame its author chose for their press card', () => {
    open({ ...ACTIVE, author: { ...INES, frame: 'frame-gold' } });
    const author = screen.getByRole('region', { name: 'AUTEUR' });
    const framed = within(author).getByTestId('pixel-image-48').parentElement!;
    expect(framed.className).toMatch(/gold/);
    cleanup();

    open(ACTIVE);
    const bare = screen.getByRole('region', { name: 'AUTEUR' });
    expect(within(bare).getByTestId('pixel-image-48').parentElement!.className).not.toMatch(/gold/);
  });

  it('keeps the drawings waiting and posting one for the journalists', () => {
    data.role = 'reader';
    open(ACTIVE);
    expect(screen.getByRole('region', { name: 'AUTEUR' })).toBeVisible();
    expect(screen.getByRole('link', { name: /^Le musée/ })).toBeVisible();
    expect(screen.queryByRole('region', { name: 'DESSINS DÉPOSÉS' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'DÉPOSER UN DESSIN' })).toBeNull();
  });
});
