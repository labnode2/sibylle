// Pixel mystère: its author changes their drawing once posted (card #114). In « Dessins déposés »,
// a « Modifier » button on one's own drawings waiting opens the form « Déposer un dessin » posts
// with, filled with the drawing, its words and its description, whose button says « Enregistrer
// les modifications » and sends a PATCH. On the drawing in play, its author only gets « Modifier
// la description » under the description, which opens a field filled with it and sends the
// description alone. Either way the drawing in play and the queue are fetched again.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { PixelQueueItem, PixelStatus } from '../../src/features/games/api';
import { PixelMysterePage } from '../../src/features/games/pixel-mystere/PixelMysterePage';
import { toast } from '../../src/ui/Toaster';

const server = vi.hoisted(() => ({
  status: null as unknown,
  queue: [] as unknown[],
  // What `PATCH /games/pixel/puzzles/{puzzle_id}` answers.
  patch: vi.fn(),
}));

// The page's other requests come from mocked hooks; changing a drawing goes through the real
// hook, down to the request it sends.
vi.mock('../../src/features/games/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/games/api')>()),
  useGames: () => ({ data: { scheduled: ['pixel'] } }),
  usePixel: () => ({ data: server.status }),
  usePixelQueue: () => ({ data: server.queue }),
}));
vi.mock('../../src/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/api/client')>()),
  api: { PATCH: server.patch },
}));
vi.mock('../../src/api/realtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/api/realtime')>()),
  useTopic: () => undefined,
}));
vi.mock('../../src/features/orgs/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/orgs/api')>()),
  useOrg: () => ({ data: { my_membership: { role: 'journalist', unlocked_colors: [40] } } }),
}));
vi.mock('../../src/ui/Toaster', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/ui/Toaster')>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));
// The drawings and the avatars draw on a canvas, which jsdom does not have.
vi.mock('../../src/features/games/pixel-mystere/MysteryDrawing', () => ({
  MysteryDrawing: ({ label }: { label: string }) => <span role="img" aria-label={label} />,
}));
vi.mock('../../src/ui/PixelImage', () => ({
  PixelImage: () => null,
}));
// The editor too: it tells the drawing it starts from and the colours unlocked, and its save
// button hands over at once the drawing redrawn in it (`editor.drawn`), else the one it started
// from.
type Image = { size: number; palette: string; pixels: string };
const NEW_DRAWING = { size: 16, palette: 'base-v1', pixels: 'BBBB' } as const;
const editor = vi.hoisted(() => ({ drawn: null as unknown }));
vi.mock('../../src/features/pixel-editor/PixelEditor', () => ({
  PixelEditor: ({
    initial,
    unlocked,
    saveLabel,
    onSave,
    onCancel,
  }: {
    initial?: Image | null;
    unlocked: number[];
    saveLabel: string;
    onSave: (drawing: Image) => void;
    onCancel: () => void;
  }) => (
    <div
      data-testid="editor"
      data-initial={initial ? `${initial.size}:${initial.pixels}` : 'blank'}
      data-unlocked={unlocked.join(',')}
    >
      <button type="button" onClick={() => onSave((editor.drawn as Image | null) ?? initial!)}>
        {saveLabel}
      </button>
      <button type="button" onClick={onCancel}>
        Annuler le dessin
      </button>
    </div>
  ),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  server.status = null;
  server.queue = [];
  editor.drawn = null;
});

const CAPTION = 'Un petit noir au comptoir,\nle matin avant le bouclage.';

const member = (n: number, pseudo: string) => ({
  id: `00000000-0000-0000-0000-0000000000a${n}`,
  pseudo,
  avatar: { size: 16, palette: 'base-v1', pixels: '' } as const,
  role: 'journalist' as const,
  joined_at: '2026-10-01T08:00:00Z',
});
const INES = member(1, 'Inès');
const SAM = member(3, 'Sam');

const ACTIVE: PixelStatus = {
  puzzle_id: 'active-1',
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
// As its author sees it: whole, with its words, and not to play.
const MINE_ACTIVE: PixelStatus = {
  ...ACTIVE,
  author: SAM,
  mine: true,
  word: 'Café',
  words: ['Café'],
  guesses_left_today: 0,
  gain_now: null,
  author_earned: 25,
};

const MY_DRAWING = { size: 32, palette: 'base-v1', pixels: 'MINE' } as const;

function item(id: string, fields: Partial<PixelQueueItem>): PixelQueueItem {
  return {
    puzzle_id: id,
    state: 'queued',
    size: 16,
    author: member(2, 'Hugo'),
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
const mine = (id: string, words: string[], fields: Partial<PixelQueueItem> = {}) =>
  item(id, { author: SAM, mine: true, word: words[0], words, drawing: MY_DRAWING, ...fields });

// As the server sends them: the drawing in play first, mine here, then those waiting.
const QUEUE = [
  mine('a', ['Café'], { state: 'active' }),
  item('b', {}),
  mine('c', ['Laurier', 'Couronne'], { size: 32, description: 'Une couronne de victoire.' }),
  mine('d', ['Sapin']),
];

function open(status: PixelStatus | null, queue: unknown[] = QUEUE) {
  server.status = status;
  server.queue = queue;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // What the page shows from the server, to see it fetched again after a change.
  client.setQueryData(['games', 'org', 'pixel'], status);
  client.setQueryData(['pixel-queue', 'org'], queue);
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/o/org/jeux/pixel']}>
        <Routes>
          <Route path="/o/:orgId/jeux/pixel" element={<PixelMysterePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

const refetched = (client: QueryClient, key: readonly string[]) =>
  client.getQueryState(key)?.isInvalidated;

const ok = { ok: true, status: 200 } as Response;

const waiting = () => {
  const queue = screen.getByRole('region', { name: 'DESSINS DÉPOSÉS' });
  return within(queue).getAllByRole('listitem') as [HTMLElement, HTMLElement, HTMLElement];
};

describe('changing one’s own drawing waiting', () => {
  it('offers « Modifier » on one’s own drawings waiting only', () => {
    open(ACTIVE);
    const [hugo, laurier, sapin] = waiting();
    expect(within(hugo).queryByRole('button')).toBeNull();
    const button = within(laurier).getByRole('button', { name: 'Modifier « Laurier »' });
    expect(button).toHaveTextContent(/^Modifier$/);
    expect(within(sapin).getByRole('button', { name: 'Modifier « Sapin »' })).toBeVisible();
    // Nothing else to change: neither the drawing in play, another's, nor its description.
    expect(screen.getAllByRole('button', { name: /^Modifier/ })).toHaveLength(2);
  });

  it('opens under it the form of « Déposer un dessin », filled with it', async () => {
    const user = userEvent.setup();
    open(ACTIVE);
    const [, laurier, sapin] = waiting();
    await user.click(within(laurier).getByRole('button', { name: 'Modifier « Laurier »' }));

    expect(within(laurier).getByRole('textbox', { name: 'LE MOT À DEVINER' })).toHaveValue(
      'Laurier',
    );
    expect(within(laurier).getByRole('textbox', { name: 'MOT 2 (AUTRE MOT ACCEPTÉ)' })).toHaveValue(
      'Couronne',
    );
    expect(within(laurier).getByRole('textbox', { name: 'DESCRIPTION (FACULTATIF)' })).toHaveValue(
      'Une couronne de victoire.',
    );
    expect(within(laurier).getByText('255 caractères restants')).toBeVisible();
    // The drawing as it is, 32 × 32 here, with the colours one unlocked.
    const editor = within(laurier).getByTestId('editor');
    expect(editor).toHaveAttribute('data-initial', '32:MINE');
    expect(editor).toHaveAttribute('data-unlocked', '40');
    expect(
      within(laurier).getByRole('button', { name: 'Enregistrer les modifications' }),
    ).toBeVisible();
    expect(within(laurier).queryByRole('button', { name: /^Modifier/ })).toBeNull();
    // One at a time: the others' button goes too, and posting a new one stays closed.
    expect(within(sapin).queryByRole('button', { name: /^Modifier/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Dessiner un Pixel mystère' })).toBeVisible();
    expect(screen.getAllByRole('textbox', { name: 'LE MOT À DEVINER' })).toHaveLength(1);
  });

  it('sends what the form holds in a PATCH, then closes it', async () => {
    server.patch.mockResolvedValue({ data: QUEUE[2], response: ok });
    const user = userEvent.setup();
    const client = open(ACTIVE);
    const [, laurier] = waiting();
    await user.click(within(laurier).getByRole('button', { name: 'Modifier « Laurier »' }));
    // Redrawn, 16 × 16 now.
    editor.drawn = NEW_DRAWING;
    const word = within(laurier).getByRole('textbox', { name: 'LE MOT À DEVINER' });
    await user.clear(word);
    await user.type(word, 'Olivier');
    await user.click(within(laurier).getByRole('button', { name: 'Retirer le mot 2' }));
    await user.click(within(laurier).getByRole('button', { name: 'Ajouter un mot accepté' }));
    await user.type(
      within(laurier).getByRole('textbox', { name: 'MOT 2 (AUTRE MOT ACCEPTÉ)' }),
      ' Rameau ',
    );
    await user.clear(within(laurier).getByRole('textbox', { name: 'DESCRIPTION (FACULTATIF)' }));
    await user.click(
      within(laurier).getByRole('button', { name: 'Enregistrer les modifications' }),
    );

    expect(server.patch).toHaveBeenCalledTimes(1);
    expect(server.patch).toHaveBeenCalledWith(
      '/api/orgs/{org_id}/games/pixel/puzzles/{puzzle_id}',
      {
        params: { path: { org_id: 'org', puzzle_id: 'c' } },
        body: { drawing: NEW_DRAWING, word: 'Olivier', other_words: ['Rameau'], description: null },
      },
    );
    // Saved, the form closes, and the drawing in play and the queue are fetched again.
    expect(
      await within(laurier).findByRole('button', { name: 'Modifier « Laurier »' }),
    ).toBeVisible();
    expect(within(laurier).queryByRole('textbox')).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('Ton dessin est modifié.');
    expect(refetched(client, ['games', 'org', 'pixel'])).toBe(true);
    expect(refetched(client, ['pixel-queue', 'org'])).toBe(true);
  });

  it('sends the rest as it was when only the description changes', async () => {
    server.patch.mockResolvedValue({ data: QUEUE[3], response: ok });
    const user = userEvent.setup();
    open(ACTIVE);
    const [, , sapin] = waiting();
    await user.click(within(sapin).getByRole('button', { name: 'Modifier « Sapin »' }));
    expect(within(sapin).getByTestId('editor')).toHaveAttribute('data-initial', '32:MINE');
    await user.type(
      within(sapin).getByRole('textbox', { name: 'DESCRIPTION (FACULTATIF)' }),
      'Le sapin de la rédaction.',
    );
    await user.click(within(sapin).getByRole('button', { name: 'Enregistrer les modifications' }));
    expect(server.patch).toHaveBeenCalledWith(
      '/api/orgs/{org_id}/games/pixel/puzzles/{puzzle_id}',
      {
        params: { path: { org_id: 'org', puzzle_id: 'd' } },
        body: {
          drawing: MY_DRAWING,
          word: 'Sapin',
          other_words: [],
          description: 'Le sapin de la rédaction.',
        },
      },
    );
  });

  it('closes on « Annuler » without sending anything', async () => {
    const user = userEvent.setup();
    open(ACTIVE);
    const [, laurier] = waiting();
    await user.click(within(laurier).getByRole('button', { name: 'Modifier « Laurier »' }));
    await user.type(within(laurier).getByRole('textbox', { name: 'LE MOT À DEVINER' }), 's');
    await user.click(within(laurier).getByRole('button', { name: 'Annuler le dessin' }));
    expect(server.patch).not.toHaveBeenCalled();
    expect(within(laurier).queryByRole('textbox')).toBeNull();
    // Opened again, it starts from the drawing as it is.
    await user.click(within(laurier).getByRole('button', { name: 'Modifier « Laurier »' }));
    expect(within(laurier).getByRole('textbox', { name: 'LE MOT À DEVINER' })).toHaveValue(
      'Laurier',
    );
  });

  it('says under the field what the server refused, the form staying open', async () => {
    server.patch.mockResolvedValue({
      error: {
        error: { code: 'validation_error', message: 'Invalid', fields: { word: 'locked' } },
      },
      response: { ok: false, status: 422 } as Response,
    });
    const user = userEvent.setup();
    open(ACTIVE);
    const [, laurier] = waiting();
    await user.click(within(laurier).getByRole('button', { name: 'Modifier « Laurier »' }));
    await user.click(
      within(laurier).getByRole('button', { name: 'Enregistrer les modifications' }),
    );
    const word = within(laurier).getByRole('textbox', { name: 'LE MOT À DEVINER' });
    expect(
      await within(laurier).findByText('Ne change plus : le dessin est en jeu.'),
    ).toBeVisible();
    expect(word).toHaveAttribute('aria-invalid', 'true');
    expect(word).toHaveValue('Laurier');
    expect(toast.success).not.toHaveBeenCalled();
  });
});

describe('changing the description of the drawing in play', () => {
  it('offers « Modifier la description » under it, to its author only', () => {
    open(MINE_ACTIVE, []);
    const author = screen.getByRole('region', { name: 'AUTEUR' });
    const button = within(author).getByRole('button', { name: 'Modifier la description' });
    const text = within(author).getByText(/^Un petit noir au comptoir,/);
    expect(text.compareDocumentPosition(button)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    cleanup();

    // A player, even one who found, or once the drawing is over: none.
    for (const status of [
      ACTIVE,
      { ...ACTIVE, found_by_me: true, word: 'Café', words: ['Café'] },
      { ...MINE_ACTIVE, state: 'finished' as const, ends_at: null },
    ]) {
      open(status, []);
      expect(screen.queryByRole('button', { name: 'Modifier la description' })).toBeNull();
      cleanup();
    }
  });

  it('is offered to its author even without a description yet', () => {
    open({ ...MINE_ACTIVE, description: null }, []);
    const author = screen.getByRole('region', { name: 'AUTEUR' });
    expect(within(author).getByRole('button', { name: 'Modifier la description' })).toBeVisible();
  });

  it('opens a field filled with it and sends the description alone', async () => {
    server.patch.mockResolvedValue({
      data: { ...QUEUE[0], description: 'Serré, sans sucre.' },
      response: ok,
    });
    const user = userEvent.setup();
    const client = open(MINE_ACTIVE, []);
    const author = screen.getByRole('region', { name: 'AUTEUR' });
    await user.click(within(author).getByRole('button', { name: 'Modifier la description' }));

    // The field takes the place of the description and of the button.
    const field = within(author).getByRole('textbox', { name: 'DESCRIPTION (FACULTATIF)' });
    expect(field).toHaveValue(CAPTION);
    expect(field).toHaveAttribute('maxlength', '280');
    expect(within(author).queryByText(/^Un petit noir au comptoir,/, { selector: 'p' })).toBeNull();
    expect(within(author).queryByRole('button', { name: 'Modifier la description' })).toBeNull();
    // Nothing else to change: the word and the drawing stay as they are.
    expect(screen.queryByRole('textbox', { name: 'LE MOT À DEVINER' })).toBeNull();

    await user.clear(field);
    await user.type(field, '  Serré, sans sucre. ');
    await user.click(within(author).getByRole('button', { name: 'Enregistrer' }));
    expect(server.patch).toHaveBeenCalledWith(
      '/api/orgs/{org_id}/games/pixel/puzzles/{puzzle_id}',
      {
        params: { path: { org_id: 'org', puzzle_id: 'active-1' } },
        body: { description: 'Serré, sans sucre.' },
      },
    );
    expect(
      await within(author).findByRole('button', { name: 'Modifier la description' }),
    ).toBeVisible();
    expect(within(author).queryByRole('textbox')).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('La description est modifiée.');
    expect(refetched(client, ['games', 'org', 'pixel'])).toBe(true);
    expect(refetched(client, ['pixel-queue', 'org'])).toBe(true);
  });

  it('removes it when the field is left empty', async () => {
    server.patch.mockResolvedValue({ data: { ...QUEUE[0], description: null }, response: ok });
    const user = userEvent.setup();
    open(MINE_ACTIVE, []);
    const author = screen.getByRole('region', { name: 'AUTEUR' });
    await user.click(within(author).getByRole('button', { name: 'Modifier la description' }));
    const field = within(author).getByRole('textbox', { name: 'DESCRIPTION (FACULTATIF)' });
    await user.clear(field);
    await user.type(field, ' {Enter} ');
    await user.click(within(author).getByRole('button', { name: 'Enregistrer' }));
    expect(server.patch).toHaveBeenCalledWith(expect.any(String), {
      params: { path: { org_id: 'org', puzzle_id: 'active-1' } },
      body: { description: null },
    });
  });

  it('goes back on « Annuler » without sending anything', async () => {
    const user = userEvent.setup();
    open(MINE_ACTIVE, []);
    const author = screen.getByRole('region', { name: 'AUTEUR' });
    await user.click(within(author).getByRole('button', { name: 'Modifier la description' }));
    await user.type(within(author).getByRole('textbox'), ' Et un croissant.');
    await user.click(within(author).getByRole('button', { name: 'Annuler' }));
    expect(server.patch).not.toHaveBeenCalled();
    expect(within(author).getByText(/^Un petit noir au comptoir,/).textContent).toBe(CAPTION);
    expect(within(author).getByRole('button', { name: 'Modifier la description' })).toBeVisible();
  });
});
