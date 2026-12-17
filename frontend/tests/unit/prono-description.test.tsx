// A prono's description (card #108): an optional text under the question, typed when the prono is
// written (by the newsroom or a reader who proposes it) and shown on its page, under the question
// and before the image and the link, as plain text with its line breaks.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { PronoDetail } from '../../src/features/pronos/api';
import { CreatePronoPage } from '../../src/features/pronos/CreatePronoPage';
import { PronoPage } from '../../src/features/pronos/PronoPage';

const server = vi.hoisted(() => ({
  create: vi.fn(),
  prono: undefined as unknown,
  role: 'journalist' as string,
}));

vi.mock('../../src/features/pronos/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/pronos/api')>()),
  useSections: () => ({ data: [{ id: 'general', name: 'Général', position: 0 }] }),
  useCreateProno: () => ({ mutate: server.create, isPending: false, error: null }),
  useUpload: () => ({ mutate: vi.fn(), isPending: false, error: null }),
  useProno: () => ({ data: server.prono, error: null }),
  usePlaceBet: () => ({ mutate: vi.fn(), isPending: false, error: null }),
}));
vi.mock('../../src/features/orgs/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/orgs/api')>()),
  useOrg: () => ({
    data: {
      title: 'La Gazette',
      max_base_gain: 50,
      my_membership: { id: 'me', role: server.role, balance: 100 },
    },
  }),
}));
vi.mock('../../src/features/notifications/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/notifications/api')>()),
  useReadProno: () => undefined,
}));
vi.mock('../../src/features/notifications/PushPrompt', () => ({ PushPrompt: () => null }));
// The rest of the page (discussion, reactions…) waits for a server that never answers here.
vi.mock('../../src/api/client', async (importOriginal) => {
  const never = () => new Promise(() => undefined);
  return {
    ...(await importOriginal<typeof import('../../src/api/client')>()),
    api: { GET: never, POST: never, PUT: never, PATCH: never, DELETE: never },
  };
});
vi.mock('../../src/api/realtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/api/realtime')>()),
  useTopic: () => undefined,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  server.role = 'journalist';
});

/** The page at `path`, with the route that shows it. */
function at(path: string, route: string, element: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={route} element={element} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const RULES = 'Score à la fin du temps réglementaire.\nSource : le site de la Ligue.';

function writing() {
  return at('/o/org/pronos/nouveau', '/o/:orgId/pronos/nouveau', <CreatePronoPage />);
}

const question = () => screen.getByRole('textbox', { name: 'LA QUESTION' });
const description = () => screen.getByRole('textbox', { name: 'DESCRIPTION (FACULTATIF)' });
/** What the form sent, once submitted. */
const sent = () => server.create.mock.calls[0]?.[0] as Record<string, unknown>;

describe('writing a prono', () => {
  it('sends its description, without the spaces around', async () => {
    const user = userEvent.setup();
    writing();
    // Just under the question.
    expect(question().compareDocumentPosition(description())).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(description()).toHaveAttribute('maxlength', '1000');
    expect(description()).toHaveAccessibleDescription('0/1 000');

    await user.type(question(), 'Nice gagne samedi ?');
    await user.type(description(), '  Score à la fin du temps réglementaire.{Enter}');
    await user.type(description(), 'Source : le site de la Ligue. ');
    await user.click(screen.getByRole('button', { name: 'Publier le prono' }));
    expect(sent()).toMatchObject({ question: 'Nice gagne samedi ?', description: RULES });
  });

  it('sends none when it is left empty', async () => {
    const user = userEvent.setup();
    writing();
    await user.type(question(), 'Nice gagne samedi ?');
    await user.type(description(), '   ');
    await user.click(screen.getByRole('button', { name: 'Publier le prono' }));
    expect(sent()).toMatchObject({ question: 'Nice gagne samedi ?', description: null });
  });

  it('lets a reader who proposes a prono describe it too', async () => {
    const user = userEvent.setup();
    server.role = 'reader';
    writing();
    await user.type(question(), 'Nice gagne samedi ?');
    await user.type(description(), 'Vu dans le journal.');
    await user.click(screen.getByRole('button', { name: 'Proposer le prono' }));
    expect(sent()).toMatchObject({ description: 'Vu dans le journal.' });
  });
});

/** « Nice ou Monaco samedi ? », open until Saturday 18:00 (Paris). */
function prono(over: Record<string, unknown> = {}): PronoDetail {
  return {
    id: 'p1',
    number: 7,
    kind: 'choice',
    question: 'Nice ou Monaco samedi ?',
    description: null,
    section: { id: 'sport', name: 'Sport', position: 0 },
    created_by: { id: 'hugo', pseudo: 'Hugo', avatar: null },
    options: [
      { id: 'nice', label: 'Nice', is_correct: null, count: 0, stake_total: 0, share_pct: 0 },
      { id: 'monaco', label: 'Monaco', is_correct: null, count: 0, stake_total: 0, share_pct: 0 },
    ],
    distribution: [],
    number_unit: null,
    open_ended: false,
    link_url: 'https://exemple.fr/derby',
    image_id: 'affiche',
    image_url: '/api/orgs/org/uploads/affiche',
    opens_at: null,
    closes_at: '2026-11-21T17:00:00Z',
    result_expected_at: null,
    base_gain: 20,
    state: 'open',
    bet_count: 0,
    pot: 0,
    relaunch_count: 0,
    message_count: 0,
    bets: [],
    my_bet: null,
    can_rebet: false,
    can_edit: false,
    can_delete: false,
    locked_fields: [],
    events: [],
    my_reports: [],
    reactions: {},
    my_reactions: [],
    ...over,
  } as unknown as PronoDetail;
}

function reading(data: PronoDetail) {
  server.prono = data;
  return at('/o/org/pronos/p1', '/o/:orgId/pronos/:pronoId', <PronoPage />);
}

describe("a prono's page", () => {
  it('shows the description under the question, before the image and the link', () => {
    reading(prono({ description: RULES }));
    const text = screen.getByText(/^Score à la fin du temps réglementaire\./);
    expect(text.tagName).toBe('P');
    // As typed, line breaks included.
    expect(text.textContent).toBe(RULES);
    const heading = screen.getByRole('heading', { level: 1, name: 'Nice ou Monaco samedi ?' });
    const image = screen.getByRole('img', { name: 'Illustration du prono' });
    const link = screen.getByRole('link', { name: /Lire l'article/ });
    const follows = (a: Node, b: Node) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(heading, text)).toBe(true);
    expect(follows(text, image)).toBe(true);
    expect(follows(text, link)).toBe(true);
  });

  it('writes it as plain text, never as HTML', () => {
    const { container } = reading(
      prono({ description: '<b>Gras</b> et <a href="https://pirate.test">un lien</a>' }),
    );
    expect(
      screen.getByText('<b>Gras</b> et <a href="https://pirate.test">un lien</a>'),
    ).toBeInTheDocument();
    expect(container.querySelector('b')).toBeNull();
    expect(container.querySelector('a[href="https://pirate.test"]')).toBeNull();
  });

  it('shows nothing more without one', () => {
    reading(prono());
    const heading = screen.getByRole('heading', { level: 1, name: 'Nice ou Monaco samedi ?' });
    const image = screen.getByRole('img', { name: 'Illustration du prono' });
    // The question, its deck (on a wide screen), then the image.
    expect(heading.nextElementSibling).toHaveTextContent(/^Les pronos/);
    expect(heading.nextElementSibling?.nextElementSibling).toBe(image);
  });
});
