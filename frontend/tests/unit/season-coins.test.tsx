// A bet whose season closed before its result: its laurels no longer move, what it brings comes
// in coins. The prono's page says so beside the bet, waiting or settled, and its « ? » explains
// the whole story; the special edition counts the gain in coins, not laurels.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { PronoDetail } from '../../src/features/pronos/api';
import { PronoPage } from '../../src/features/pronos/PronoPage';

// The avatars draw on a canvas, which jsdom does not have.
vi.mock('../../src/ui/PixelImage', () => ({
  PixelImage: () => <i />,
  AvatarStack: () => null,
}));

const server = vi.hoisted(() => ({ prono: undefined as unknown }));

vi.mock('../../src/features/pronos/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/pronos/api')>()),
  useSections: () => ({ data: [{ id: 'general', name: 'Général', position: 0 }] }),
  useProno: () => ({ data: server.prono, error: null }),
  usePlaceBet: () => ({ mutate: vi.fn(), isPending: false, error: null }),
}));
vi.mock('../../src/features/orgs/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/orgs/api')>()),
  useOrg: () => ({
    data: {
      title: 'La Gazette',
      max_base_gain: 50,
      my_membership: { id: 'cami', role: 'reader', balance: 100 },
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

const cami = {
  id: 'cami',
  pseudo: 'Cami',
  role: 'reader',
  avatar: { size: 16, palette: 'x', pixels: 'cami' },
  frame: null,
  animation: null,
  joined_at: '2026-11-01T00:00:00Z',
  streak: 0,
};
const hugo = { ...cami, id: 'hugo', pseudo: 'Hugo', role: 'journalist' };

const option = (id: string, label: string, isCorrect: boolean | null) => ({
  id,
  label,
  member: null,
  is_correct: isCorrect,
  count: 1,
  stake_total: 10,
  share_pct: 50,
});

const myBet = (over: Record<string, unknown> = {}) => ({
  id: 'bet',
  member: cami,
  option_id: 'nice',
  number_value: null,
  date_value: null,
  answer: 'Nice',
  stake: 10,
  rank: 1,
  placed_at: '2026-12-19T11:00:00Z',
  superseded: false,
  outcome: 'pending',
  payout: 0,
  in_coins: true,
  ...over,
});

function prono(over: Record<string, unknown> = {}): PronoDetail {
  return {
    id: 'p1',
    number: 12,
    kind: 'choice',
    question: 'Nice ou Monaco samedi ?',
    description: null,
    section: { id: 'general', name: 'Général', position: 0 },
    options: [option('nice', 'Nice', null), option('monaco', 'Monaco', null)],
    distribution: [],
    bets: [],
    my_bet: myBet(),
    can_rebet: false,
    number_unit: null,
    open_ended: false,
    link_url: null,
    image_id: null,
    image_url: null,
    opens_at: null,
    closes_at: '2026-12-23T11:00:00Z',
    result_expected_at: null,
    base_gain: 20,
    state: 'closed',
    bet_count: 2,
    pot: 20,
    relaunch_count: 0,
    message_count: 0,
    created_by: hugo,
    can_edit: false,
    can_delete: false,
    locked_fields: [],
    events: [],
    reactions: [],
    my_reports: [],
    special_edition: null,
    ...over,
  } as unknown as PronoDetail;
}

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/o/org/pronos/p1']}>
        <Routes>
          <Route path="/o/:orgId/pronos/:pronoId" element={<PronoPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('a bet whose season is closed', () => {
  it('says beside the bet that it will pay in coins, and explains why', async () => {
    server.prono = prono();
    const user = userEvent.setup();
    show();
    expect(screen.getByText('Saison close : se réglera en pièces')).toBeInTheDocument();
    const why = screen.getByRole('button', { name: 'Pourquoi en pièces ?' });
    await user.click(why);
    expect(screen.getByRole('tooltip')).toHaveTextContent(
      /ses lauriers sont gravés sur les trophées et ne bougent plus/,
    );
    expect(screen.getByRole('tooltip')).toHaveTextContent(/te rapportera donc des pièces/);
  });

  it('says nothing for a bet of the season in progress', () => {
    server.prono = prono({ my_bet: myBet({ in_coins: false }) });
    show();
    expect(screen.getByText('TON PRONO')).toBeInTheDocument();
    expect(screen.queryByText(/Saison close/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pourquoi en pièces ?' })).toBeNull();
  });

  it('counts the gain in coins in the special edition', async () => {
    server.prono = prono({
      state: 'resolved',
      options: [option('nice', 'Nice', true), option('monaco', 'Monaco', false)],
      my_bet: myBet({ outcome: 'won', payout: 40 }),
      special_edition: {
        settlement_seq: 1,
        kind: 'resolution',
        result: 'Nice',
        settled_at: '2026-12-24T11:00:00Z',
        settled_by: hugo,
        pot: 20,
        pot_lost: false,
        winners: [
          {
            member: cami,
            bet_id: 'bet',
            stake: 10,
            payout: 40,
            base_gain: 20,
            early_bird: 0,
            pot_share: 20,
            in_coins: true,
          },
        ],
      },
    });
    const user = userEvent.setup();
    show();
    const mine = screen.getByLabelText('Ton résultat');
    expect(within(mine).getByText('GAGNÉ')).toBeInTheDocument();
    // The amount, last in the card: coins, not laurels.
    expect(mine).toHaveTextContent(/\+40 pièces$/);
    expect(within(mine).getByText('Saison close : réglé en pièces')).toBeInTheDocument();
    await user.click(within(mine).getByRole('button', { name: 'Pourquoi en pièces ?' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent(/t'est versé en pièces/);
  });
});
