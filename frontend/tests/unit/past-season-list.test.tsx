// A prono published in a season that is over, in the list of articles: « ANCIENNE SAISON » beside
// its question while it is open, and its pot in coins when the server says so (pot_in_coins: the
// member's bet pays in coins, or, without one, the prono takes no more bets and all pay in coins).
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { PronoListItem } from '../../src/features/pronos/api';
import { PronoListPage } from '../../src/features/pronos/PronoListPage';

vi.mock('../../src/ui/PixelImage', () => ({ PixelImage: () => null }));
vi.mock('../../src/features/notifications/api', () => ({
  useUnread: () => ({ data: undefined }),
}));
vi.mock('../../src/features/orgs/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/orgs/api')>()),
  useOrg: () => ({ data: { my_membership: { role: 'reader' } } }),
}));

const SECTION = { id: 'bureau', name: 'Bureau' };

function prono(
  id: string,
  question: string,
  { state = 'open', past = false, coins = false } = {},
): PronoListItem {
  return {
    id,
    state,
    question,
    section: SECTION,
    opens_at: null,
    closes_at: '2026-12-27T12:00:00Z',
    bet_count: 4,
    message_count: 0,
    pot: 40,
    past_season: past,
    pot_in_coins: coins,
  } as PronoListItem;
}

const pronos = { current: [] as PronoListItem[] };
vi.mock('../../src/features/pronos/api', () => ({
  usePronoList: () => ({
    isPending: false,
    hasNextPage: false,
    data: { pages: [{ items: pronos.current }] },
  }),
  useSections: () => ({ data: [SECTION] }),
}));
vi.mock('../../src/features/briefs/api', () => ({
  useBriefList: () => ({ isPending: false, hasNextPage: false, data: { pages: [{ items: [] }] } }),
}));

afterEach(cleanup);

function card(question: string): HTMLElement {
  return screen.getByText(question).closest('a')!;
}

function show(items: PronoListItem[]) {
  pronos.current = items;
  render(
    <MemoryRouter>
      <PronoListPage />
    </MemoryRouter>,
  );
}

describe('a prono of a past season in the list', () => {
  it('says so beside its question while it is open', () => {
    show([
      prono('salle', 'Quel nom pour la salle ?', { past: true }),
      prono('cafes', 'Combien de cafés ?'),
    ]);
    expect(card('Quel nom pour la salle ?')).toHaveTextContent('ANCIENNE SAISON');
    expect(card('Combien de cafés ?')).not.toHaveTextContent('ANCIENNE SAISON');
  });

  it('no longer says so once it is closed', () => {
    show([prono('salle', 'Quel nom pour la salle ?', { state: 'closed', past: true })]);
    expect(card('Quel nom pour la salle ?')).not.toHaveTextContent('ANCIENNE SAISON');
  });

  it('shows its pot in coins when the server says so, in laurels otherwise', () => {
    show([
      prono('salle', 'Quel nom pour la salle ?', { past: true, coins: true }),
      prono('phare', 'Le phare sera-t-il repeint ?', { past: true }),
    ]);
    expect(card('Quel nom pour la salle ?')).toHaveTextContent(/CAGNOTTE 40\s*pièces/);
    expect(card('Le phare sera-t-il repeint ?')).toHaveTextContent(/CAGNOTTE 40\s*lauriers/);
  });
});
