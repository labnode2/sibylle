// « QUI ? »: a prono whose answers are members of the newsroom, those its author ticks and nobody
// else. The form groups the members by role (the editor, the journalists, the readers), each
// group ticked or cleared at once, a search narrows a large newsroom, and the members ticked go
// in the order of the list. Once someone bet, the people stay, greyed. On the prono's page, each
// answer shows its person's avatar.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { PronoDetail } from '../../src/features/pronos/api';
import { CreatePronoPage, EditPronoPage } from '../../src/features/pronos/CreatePronoPage';
import { PronoPage } from '../../src/features/pronos/PronoPage';

// The avatars draw on a canvas, which jsdom does not have: each one leaves a mark instead.
vi.mock('../../src/ui/PixelImage', () => ({
  PixelImage: ({ image }: { image: { pixels: string } }) => <i data-avatar={image.pixels} />,
  AvatarStack: () => null,
}));

const server = vi.hoisted(() => ({
  create: vi.fn(),
  edit: vi.fn(),
  prono: undefined as unknown,
  members: [] as unknown[],
}));

vi.mock('../../src/features/pronos/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/pronos/api')>()),
  useSections: () => ({ data: [{ id: 'general', name: 'Général', position: 0 }] }),
  useCreateProno: () => ({ mutate: server.create, isPending: false, error: null }),
  useEditProno: () => ({ mutate: server.edit, isPending: false, error: null }),
  useUpload: () => ({ mutate: vi.fn(), isPending: false, error: null }),
  useProno: () => ({ data: server.prono, error: null }),
  usePlaceBet: () => ({ mutate: vi.fn(), isPending: false, error: null }),
}));
vi.mock('../../src/features/admin/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/admin/api')>()),
  useMembers: () => ({ data: server.members }),
}));
vi.mock('../../src/features/orgs/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/orgs/api')>()),
  useOrg: () => ({
    data: {
      title: 'La Gazette',
      max_base_gain: 50,
      my_membership: { id: 'me', role: 'journalist', balance: 100 },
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
});

/** A member of the newsroom; their id is their pseudo, and so is their avatar's mark. */
const member = (pseudo: string, role: string) => ({
  id: pseudo,
  pseudo,
  role,
  avatar: { size: 16, palette: 'x', pixels: pseudo },
  frame: null,
  animation: null,
  joined_at: '2026-11-01T00:00:00Z',
  streak: 0,
  balance: 100,
});

const NEWSROOM = [
  member('Zoé', 'reader'),
  member('Hugo', 'journalist'),
  member('Inès', 'editor'),
  member('Léo', 'reader'),
  member('Amir', 'journalist'),
  member('Cami', 'reader'),
];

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

const group = (name: string) => screen.getByRole('group', { name });
const chip = (pseudo: string) => screen.getByRole('button', { name: pseudo });

describe('writing a prono about people', () => {
  it('sends the members ticked, in the order of the list, and only them', async () => {
    server.members = NEWSROOM;
    const user = userEvent.setup();
    at('/o/org/pronos/nouveau', '/o/:orgId/pronos/nouveau', <CreatePronoPage />);
    await user.click(screen.getByRole('button', { name: 'QUI ?' }));

    // By role, the editor first, each group in the order of the pseudos.
    const names = (role: string) =>
      within(group(role))
        .getAllByRole('button', { pressed: false })
        .map((button) => button.textContent);
    expect(names('RÉDACTION EN CHEF')).toEqual(['Inès']);
    expect(names('JOURNALISTES')).toEqual(['Amir', 'Hugo']);
    expect(names('LECTEUR·RICES')).toEqual(['Cami', 'Léo', 'Zoé']);
    expect(screen.getByText('LES PERSONNES · 0')).toBeInTheDocument();
    // A small newsroom needs no search.
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();

    await user.click(chip('Zoé'));
    await user.click(within(group('JOURNALISTES')).getByRole('button', { name: 'Tout cocher' }));
    expect(chip('Amir')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('Hugo')).toHaveAttribute('aria-pressed', 'true');
    await user.click(chip('Amir'));
    await user.click(chip('Inès'));
    expect(screen.getByText('LES PERSONNES · 3')).toBeInTheDocument();

    await user.type(
      screen.getByRole('textbox', { name: 'LA QUESTION' }),
      'Qui arrivera en retard lundi ?',
    );
    await user.click(screen.getByRole('button', { name: 'Publier le prono' }));
    expect(server.create.mock.calls[0]?.[0]).toMatchObject({
      kind: 'member',
      question: 'Qui arrivera en retard lundi ?',
      options: [],
      member_ids: ['Inès', 'Hugo', 'Zoé'],
    });
  });

  it('clears a group at once, and finds a pseudo without its accents', async () => {
    server.members = [
      ...NEWSROOM,
      ...['Manon', 'Nina', 'Paul', 'Sacha'].map((pseudo) => member(pseudo, 'reader')),
    ];
    const user = userEvent.setup();
    at('/o/org/pronos/nouveau', '/o/:orgId/pronos/nouveau', <CreatePronoPage />);
    await user.click(screen.getByRole('button', { name: 'QUI ?' }));

    const readers = () => group('LECTEUR·RICES');
    await user.click(within(readers()).getByRole('button', { name: 'Tout cocher' }));
    expect(screen.getByText('LES PERSONNES · 7')).toBeInTheDocument();
    await user.click(within(readers()).getByRole('button', { name: 'Tout décocher' }));
    expect(screen.getByText('LES PERSONNES · 0')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Chercher un pseudo' }), 'leo');
    expect(screen.queryByRole('group', { name: 'JOURNALISTES' })).not.toBeInTheDocument();
    expect(within(readers()).getByText('LECTEUR·RICES · 1')).toBeInTheDocument();
    // « Tout cocher » ticks the members found, not the whole group.
    await user.click(within(readers()).getByRole('button', { name: 'Tout cocher' }));
    expect(screen.getByText('LES PERSONNES · 1')).toBeInTheDocument();
    await user.clear(screen.getByRole('searchbox'));
    await user.type(screen.getByRole('searchbox'), 'xyz');
    expect(screen.getByText('Personne ne porte ce pseudo.')).toBeInTheDocument();
  });
});

const answer = (person: ReturnType<typeof member>, count = 0) => ({
  id: `o-${person.id}`,
  label: person.pseudo,
  member: person,
  is_correct: null,
  count,
  stake_total: count * 10,
  share_pct: count ? 100 : 0,
});

function pronoAbout(over: Record<string, unknown> = {}): PronoDetail {
  const [, hugo, ines] = NEWSROOM;
  return {
    id: 'p1',
    number: 12,
    kind: 'member',
    question: 'Qui arrivera en retard lundi ?',
    description: null,
    section: { id: 'general', name: 'Général', position: 0 },
    options: [answer(ines!), answer(hugo!, 1)],
    distribution: [],
    bets: [],
    my_bet: null,
    can_rebet: false,
    number_unit: null,
    open_ended: false,
    link_url: null,
    image_id: null,
    image_url: null,
    opens_at: null,
    closes_at: '2030-11-21T17:00:00Z',
    result_expected_at: null,
    base_gain: 20,
    state: 'open',
    bet_count: 1,
    pot: 10,
    relaunch_count: 0,
    message_count: 0,
    created_by: hugo,
    can_edit: true,
    can_delete: false,
    locked_fields: [],
    events: [],
    reactions: [],
    my_reports: [],
    special_edition: null,
    ...over,
  } as unknown as PronoDetail;
}

describe('a prono about people', () => {
  it('keeps its people once someone bet', async () => {
    server.members = NEWSROOM;
    server.prono = pronoAbout({
      locked_fields: ['kind', 'options', 'open_ended', 'base_gain', 'number_unit', 'opens_at'],
    });
    const user = userEvent.setup();
    at('/o/org/pronos/p1/modifier', '/o/:orgId/pronos/:pronoId/modifier', <EditPronoPage />);

    const people = screen.getByRole('group', { name: 'LES PERSONNES · 2' });
    expect(within(people).getByRole('button', { name: 'Inès' })).toBeDisabled();
    expect(within(people).getByRole('button', { name: 'Hugo' })).toBeDisabled();
    expect(within(people).getByText('VERROUILLÉ : DES PARIS ONT DÉJÀ ÉTÉ FAITS')).toBeVisible();
    // Nobody else is offered.
    expect(screen.queryByRole('button', { name: 'Zoé' })).not.toBeInTheDocument();

    const question = screen.getByRole('textbox', { name: 'LA QUESTION' });
    await user.clear(question);
    await user.type(question, 'Qui finira le gâteau ?');
    await user.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }));
    expect(server.edit.mock.calls[0]?.[0]).toEqual({ question: 'Qui finira le gâteau ?' });
  });

  it('shows each answer with its person’s avatar', () => {
    server.prono = pronoAbout();
    at('/o/org/pronos/p1', '/o/:orgId/pronos/:pronoId', <PronoPage />);
    const ballot = screen.getByRole('region', { name: 'TON PRONOSTIC' });
    const answers = within(ballot).getAllByRole('button');
    expect(
      answers.map((button) => button.querySelector('[data-avatar]')?.getAttribute('data-avatar')),
    ).toEqual(['Inès', 'Hugo']);
    expect(answers[1]).toHaveTextContent('Hugo');
  });
});
