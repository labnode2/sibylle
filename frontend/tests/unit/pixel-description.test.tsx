// Pixel mystère: the description an author gives their drawing (card #113), a short caption,
// optional. « Déposer un dessin » asks for it under the words, 280 characters at most, reminding
// not to give the word, and sends it with the drawing. Everyone reads it from the start, on the
// plaque « AUTEUR » under the drawing, under the pseudo, and in the museum under the word and the
// pseudo, on the same plaque; in the drawings waiting, only its author does. Plain text: its line breaks stay, no HTML.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { PixelMuseumItem, PixelStatus } from '../../src/features/games/api';
import { PixelMuseumPage } from '../../src/features/games/pixel-mystere/PixelMuseumPage';
import { PixelMysterePage } from '../../src/features/games/pixel-mystere/PixelMysterePage';

const server = vi.hoisted(() => ({
  status: null as unknown,
  queue: [] as unknown[],
  museum: [] as unknown[],
  // What `POST /games/pixel/puzzles` answers.
  post: vi.fn(),
}));

// The page's other requests come from mocked hooks; posting a drawing goes through the real one,
// down to the request it sends.
vi.mock('../../src/features/games/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/games/api')>()),
  useGames: () => ({ data: { scheduled: ['pixel'] } }),
  usePixel: () => ({ data: server.status }),
  usePixelQueue: () => ({ data: server.queue }),
  usePixelMuseum: () => ({ data: server.museum, isError: false }),
}));
vi.mock('../../src/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/api/client')>()),
  api: { POST: server.post },
}));
vi.mock('../../src/api/realtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/api/realtime')>()),
  useTopic: () => undefined,
}));
vi.mock('../../src/features/orgs/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/orgs/api')>()),
  useOrg: () => ({ data: { my_membership: { role: 'journalist', unlocked_colors: [] } } }),
}));
// The drawings and the avatars draw on a canvas, which jsdom does not have.
vi.mock('../../src/features/games/pixel-mystere/MysteryDrawing', () => ({
  MysteryDrawing: ({ label }: { label: string }) => <span role="img" aria-label={label} />,
}));
vi.mock('../../src/ui/PixelImage', () => ({
  PixelImage: ({ label }: { label?: string }) =>
    label ? <span role="img" aria-label={label} /> : null,
}));
// The editor too: here, its « Déposer » hands over a drawing at once.
const DRAWING = { size: 16, palette: 'base-v1', pixels: 'AAAA' } as const;
vi.mock('../../src/features/pixel-editor/PixelEditor', () => ({
  PixelEditor: ({ onSave }: { onSave: (drawing: typeof DRAWING) => void }) => (
    <button type="button" onClick={() => onSave(DRAWING)}>
      Déposer
    </button>
  ),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  server.status = null;
  server.queue = [];
  server.museum = [];
});

const CAPTION = 'Un petit noir au comptoir,\nle matin avant le bouclage.';
const HINT =
  "Une courte légende, lue par toute la rédaction dès le début de la partie : n'y donne pas le mot !";

const member = (n: number, pseudo: string) => ({
  id: `00000000-0000-0000-0000-0000000000a${n}`,
  pseudo,
  avatar: { size: 16, palette: 'base-v1', pixels: '' } as const,
  role: 'journalist' as const,
  joined_at: '2026-10-01T08:00:00Z',
});
const INES = member(1, 'Inès');

const ACTIVE: PixelStatus = {
  puzzle_id: '00000000-0000-0000-0000-000000000001',
  size: 16,
  author: INES,
  description: CAPTION,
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
  ends_at: null,
  reveal_anchor_at: null,
  reveal_anchor_count: null,
  rushed: false,
  gain_now: 42,
  author_earned: null,
  next_start_at: null,
};

function open(path: string, route: string, element: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={route} element={element} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const game = () => open('/o/org/jeux/pixel', '/o/:orgId/jeux/pixel', <PixelMysterePage />);
const museum = () =>
  open('/o/org/jeux/pixel/musee', '/o/:orgId/jeux/pixel/musee', <PixelMuseumPage />);

const posted = { ok: true, status: 201 } as Response;
/** The body of the drawing posted. */
const sent = () =>
  (server.post.mock.calls[0]?.[1] as { body: Record<string, unknown> } | undefined)?.body;

describe('posting a drawing with a description', () => {
  it('asks for it under the words, 280 characters at most, without giving the word', async () => {
    const user = userEvent.setup();
    game();
    await user.click(screen.getByRole('button', { name: 'Dessiner un Pixel mystère' }));
    const field = screen.getByRole('textbox', { name: 'DESCRIPTION (FACULTATIF)' });
    expect(field.tagName).toBe('TEXTAREA');
    expect(field).toHaveAttribute('maxlength', '280');
    expect(field).not.toBeRequired();
    expect(field).toHaveAccessibleDescription(`${HINT} 280 caractères restants`);
    // Under the words, before the drawing.
    const add = screen.getByRole('button', { name: 'Ajouter un mot accepté' });
    expect(add.compareDocumentPosition(field)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(field.compareDocumentPosition(screen.getByRole('button', { name: 'Déposer' }))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );

    await user.type(field, 'Un petit noir');
    expect(screen.getByText('267 caractères restants')).toBeVisible();
  });

  it('sends it in the POST, without the spaces around, its line breaks kept', async () => {
    server.post.mockResolvedValue({
      data: { state: 'queued', description: CAPTION },
      response: posted,
    });
    const user = userEvent.setup();
    game();
    await user.click(screen.getByRole('button', { name: 'Dessiner un Pixel mystère' }));
    await user.type(screen.getByRole('textbox', { name: 'LE MOT À DEVINER' }), 'Café');
    const field = screen.getByRole('textbox', { name: 'DESCRIPTION (FACULTATIF)' });
    await user.type(field, '  Un petit noir au comptoir,{Enter}le matin avant le bouclage.  ');
    await user.click(screen.getByRole('button', { name: 'Déposer' }));

    expect(server.post).toHaveBeenCalledWith('/api/orgs/{org_id}/games/pixel/puzzles', {
      params: { path: { org_id: 'org' } },
      body: { drawing: DRAWING, word: 'Café', other_words: [], description: CAPTION },
    });
    // Posted, the form closes; opened again, it starts empty.
    await user.click(await screen.findByRole('button', { name: 'Dessiner un Pixel mystère' }));
    expect(screen.getByRole('textbox', { name: 'DESCRIPTION (FACULTATIF)' })).toHaveValue('');
  });

  it('sends none when it is left empty', async () => {
    server.post.mockResolvedValue({
      data: { state: 'active', description: null },
      response: posted,
    });
    const user = userEvent.setup();
    game();
    await user.click(screen.getByRole('button', { name: 'Dessiner un Pixel mystère' }));
    await user.type(screen.getByRole('textbox', { name: 'LE MOT À DEVINER' }), 'Café');
    await user.type(
      screen.getByRole('textbox', { name: 'DESCRIPTION (FACULTATIF)' }),
      '  {Enter} ',
    );
    await user.click(screen.getByRole('button', { name: 'Déposer' }));
    expect(sent()).toMatchObject({ word: 'Café', description: null });
  });

  it('says under it when the server finds it too long', async () => {
    server.post.mockResolvedValue({
      error: {
        error: {
          code: 'validation_error',
          message: 'Invalid',
          fields: { description: 'string_too_long' },
        },
      },
      response: { ok: false, status: 422 } as Response,
    });
    const user = userEvent.setup();
    game();
    await user.click(screen.getByRole('button', { name: 'Dessiner un Pixel mystère' }));
    await user.type(screen.getByRole('textbox', { name: 'LE MOT À DEVINER' }), 'Café');
    const field = screen.getByRole('textbox', { name: 'DESCRIPTION (FACULTATIF)' });
    await user.type(field, 'Un petit noir.');
    await user.click(screen.getByRole('button', { name: 'Déposer' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Trop long.');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription(`${HINT} 266 caractères restants Trop long.`);
    // The form stays open, with what was typed.
    expect(field).toHaveValue('Un petit noir.');
  });
});

describe('reading the description', () => {
  it('shows it on the plaque under the drawing, under the pseudo, to a player still looking', () => {
    server.status = ACTIVE;
    game();
    const author = screen.getByRole('region', { name: 'AUTEUR' });
    const text = within(author).getByText(/^Un petit noir au comptoir,/);
    // As typed: the line break stays.
    expect(text.textContent).toBe(CAPTION);
    expect(follows(within(author).getByText('Inès'), text)).toBe(true);
    expect(follows(screen.getByRole('img', { name: /pixels dévoilés/ }), author)).toBe(true);
  });

  it('shows nothing more without one', () => {
    server.status = { ...ACTIVE, description: null };
    game();
    const author = screen.getByRole('region', { name: 'AUTEUR' });
    expect(within(author).getAllByText(/./)).toHaveLength(2);
  });

  it('shows it as plain text, never as HTML', () => {
    server.status = { ...ACTIVE, description: '<b>Café</b> <img src=x onerror=alert(1)>' };
    game();
    const author = screen.getByRole('region', { name: 'AUTEUR' });
    expect(within(author).getByText('<b>Café</b> <img src=x onerror=alert(1)>')).toBeVisible();
    expect(author.querySelector('b, img')).toBeNull();
  });

  it('shows it under the word of each drawing of the museum, under its author as on the plaque', () => {
    server.museum = [museumItem('Café', CAPTION), museumItem('Boule', null)];
    museum();
    const label = screen.getByText('Café').closest('figcaption')!;
    const text = within(label).getByText(/^Un petit noir au comptoir,/);
    expect(text.textContent).toBe(CAPTION);
    expect(follows(within(label).getByText('Café'), within(label).getByText('Inès'))).toBe(true);
    expect(follows(within(label).getByText('Inès'), text)).toBe(true);
  });

  it('shows in the museum nothing more for a drawing without one', async () => {
    const user = userEvent.setup();
    server.museum = [museumItem('Café', CAPTION), museumItem('Boule', null)];
    museum();
    await user.click(screen.getByRole('button', { name: 'Dessin suivant' }));
    const label = screen.getByText('Boule').closest('figcaption')!;
    expect(within(label).queryByText(/comptoir/)).toBeNull();
    expect([...label.children].map((child) => child.textContent)).toEqual([
      'Boule',
      'Inès',
      expect.any(String),
      'TROUVÉ PAR 2 PERSONNES',
    ]);
  });

  it('shows in the drawings waiting the description of one’s own only', () => {
    server.status = ACTIVE;
    server.queue = [
      queueItem('b', { author: member(2, 'Hugo') }),
      queueItem('c', {
        author: member(3, 'Sam'),
        mine: true,
        word: 'Laurier',
        words: ['Laurier'],
        drawing: DRAWING,
        description: 'Une couronne de victoire.',
      }),
    ];
    game();
    const queue = screen.getByRole('region', { name: 'DESSINS DÉPOSÉS' });
    const [hugo, mine] = within(queue).getAllByRole('listitem') as [HTMLElement, HTMLElement];
    expect(within(mine).getByText('Une couronne de victoire.')).toBeVisible();
    // Another journalist's: the « ? », the counts and who drew it, nothing more.
    expect(hugo).toHaveTextContent(/^\?EN ATTENTE · 16 × 16 · 4 LETTRESPar Hugo$/);
  });
});

const follows = (first: Element, second: Element) =>
  Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

function museumItem(word: string, description: string | null): PixelMuseumItem {
  return {
    puzzle_id: `puzzle-${word}`,
    size: 16,
    drawing: DRAWING,
    word,
    description,
    author: INES,
    finished_at: '2026-11-16T07:00:00Z',
    found_count: 2,
  };
}

function queueItem(id: string, fields: Record<string, unknown>) {
  return {
    puzzle_id: id,
    state: 'queued',
    size: 16,
    letters: 4,
    spaces: 0,
    hyphens: 0,
    apostrophes: 0,
    mine: false,
    word: null,
    words: null,
    drawing: null,
    description: null,
    created_at: '',
    ...fields,
  };
}
