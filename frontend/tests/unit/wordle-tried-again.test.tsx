// A Wordle word tried twice costs one try only (card #109). The page does not send a word its grid
// already has, accents and case aside, and says so as the server would. A try that fails, refused
// or left unanswered (network cut, tab asleep), asks for the game again, so that the grid shows
// what the server kept; and so does the page shown again, however fresh its game.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { WordleStatus } from '../../src/features/games/api';
import { WordlePage } from '../../src/features/games/wordle/WordlePage';

type Answer = { data?: unknown; error?: unknown; response: Response };

const server = vi.hoisted(() => ({
  /** The game the server keeps, as a GET answers it. */
  game: undefined as unknown,
  GET: vi.fn(),
  POST: vi.fn(),
}));
vi.mock('../../src/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/api/client')>()),
  api: { GET: server.GET, POST: server.POST },
}));
vi.mock('../../src/api/realtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/api/realtime')>()),
  useTopic: () => undefined,
}));

const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const failed = (status: number, code: string, fields?: Record<string, string>): Answer => ({
  error: { error: { code, message: `refusé : ${code}`, fields } },
  response: new Response(null, { status }),
});

const ABSENT = ['absent', 'absent', 'absent', 'absent', 'absent'] as const;
const ECOLE = { word: 'ecole', marks: ['absent', 'present', 'absent', 'absent', 'correct'] };

const fresh: WordleStatus = {
  day: '2026-12-17',
  state: 'playing',
  level: 2,
  tries: [],
  tries_left: 6,
  hint: null,
  laurels: null,
  streak_bonus: null,
  doubled: false,
  solution: null,
  streak: { current: 0, joker: false },
  ranking: [],
};
// « école » tried: kept by the server, whether its answer came back or not.
const afterEcole: WordleStatus = {
  ...fresh,
  tries: [{ ...ECOLE, marks: [...ECOLE.marks] as WordleStatus['tries'][number]['marks'] }],
  tries_left: 5,
};

beforeEach(() => {
  server.GET.mockImplementation(() => Promise.resolve(ok(server.game)));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function show(game: WordleStatus) {
  server.game = game;
  // As the app's: a game asked less than 30 s ago is fresh.
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/o/org/jeux/wordle']}>
        <Routes>
          <Route path="/o/:orgId/jeux/wordle" element={<WordlePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Types the word on the device's keyboard, accents and capitals as they come, then Entrée. */
function typeAndSend(word: string) {
  for (const key of word) fireEvent.keyDown(window, { key });
  fireEvent.click(screen.getByRole('button', { name: 'Entrée' }));
}

const letters = (row: number) =>
  within(screen.getAllByRole('row')[row]!)
    .getAllByRole('gridcell')
    .map((cell) => cell.textContent);
const marked = (row: number) =>
  within(screen.getAllByRole('row')[row]!)
    .getAllByRole('gridcell')
    .map((cell) => cell.getAttribute('data-mark'));
const said = () => screen.getByRole('status');

describe('WordlePage, a word tried again', () => {
  it('is not sent, in any case or with its accents, and is refused as the server would', async () => {
    show(afterEcole);
    await screen.findByRole('grid');
    for (const again of ['ecole', 'ÉCOLE', 'École']) {
      typeAndSend(again);
      expect(said()).toHaveTextContent('Tu as déjà essayé ce mot.');
      expect(letters(1)).toEqual(['E', 'C', 'O', 'L', 'E']);
      for (let i = 0; i < 5; i++) fireEvent.keyDown(window, { key: 'Backspace' });
      // Typing again puts the count of tries back.
      expect(said()).toHaveTextContent('5 essais restants.');
    }
    expect(server.POST).not.toHaveBeenCalled();
    expect(server.GET).toHaveBeenCalledTimes(1);

    // Another word goes.
    server.POST.mockResolvedValueOnce(
      ok({ ...afterEcole, tries: [...afterEcole.tries, { word: 'boule', marks: [...ABSENT] }] }),
    );
    typeAndSend('boule');
    await waitFor(() => expect(letters(1)).toEqual(['B', 'O', 'U', 'L', 'E']));
    expect(server.POST).toHaveBeenCalledTimes(1);
    expect(server.POST.mock.calls[0]![1]).toMatchObject({ body: { word: 'boule' } });
  });
});

describe('WordlePage, a try that fails', () => {
  const failures: [string, () => Promise<Answer>, WordleStatus][] = [
    ['the network cut', () => Promise.reject(new TypeError('Failed to fetch')), afterEcole],
    ['a server error', () => Promise.resolve(failed(502, 'error')), afterEcole],
    [
      'already tried',
      () => Promise.resolve(failed(422, 'validation_error', { word: 'already_tried' })),
      afterEcole,
    ],
    [
      'the game over',
      () => Promise.resolve(failed(409, 'wordle_over')),
      {
        ...afterEcole,
        state: 'lost',
        tries_left: 0,
        solution: 'matin',
        tries: Array.from({ length: 6 }, () => ({ ...ECOLE, marks: [...ABSENT] })),
      },
    ],
  ];

  it.each(failures)('asks for the game again: %s', async (_name, answer, kept) => {
    show(fresh);
    await screen.findByRole('grid');
    expect(letters(0)).toEqual(['', '', '', '', '']);
    // The server keeps the try, but its answer never makes it back.
    server.POST.mockImplementationOnce(() => {
      server.game = kept;
      return answer();
    });
    typeAndSend('école');

    // The grid shows what the server kept.
    await waitFor(() => expect(marked(0)).toEqual(kept.tries[0]!.marks));
    expect(letters(0)).toEqual(['E', 'C', 'O', 'L', 'E']);
    expect(server.GET).toHaveBeenCalledTimes(2);
  });

  it('keeps the word typed, which the grid now has: sent again, it is refused here', async () => {
    show(fresh);
    await screen.findByRole('grid');
    server.POST.mockImplementationOnce(() => {
      server.game = afterEcole;
      return Promise.reject(new TypeError('Failed to fetch'));
    });
    typeAndSend('ecole');
    await waitFor(() => expect(marked(0)).toEqual(ECOLE.marks));
    expect(said()).toHaveTextContent('Une erreur est survenue.');
    expect(letters(1)).toEqual(['E', 'C', 'O', 'L', 'E']);

    fireEvent.click(screen.getByRole('button', { name: 'Entrée' }));
    expect(said()).toHaveTextContent('Tu as déjà essayé ce mot.');
    expect(server.POST).toHaveBeenCalledTimes(1);
  });
});

describe('WordlePage, shown again', () => {
  it('asks for the game again, however fresh', async () => {
    show(fresh);
    await screen.findByRole('grid');
    expect(server.GET).toHaveBeenCalledTimes(1);
    // A try played meanwhile: its answer lost while the tab slept, or played in another tab.
    server.game = afterEcole;
    act(() => {
      window.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(marked(0)).toEqual(ECOLE.marks));
    expect(server.GET).toHaveBeenCalledTimes(2);
  });
});
