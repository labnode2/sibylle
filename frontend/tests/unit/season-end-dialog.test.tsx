// The news of a season's end, once: the ball engraved with the gold laurels and the rank for those
// who played, those gold laurels turned into as many coins for everyone, and everyone back to the
// starting balance for the season that starts. Closed whichever way, it is marked as seen.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { SeasonCoins } from '../../src/features/coins/api';
import { SeasonEndDialog } from '../../src/features/coins/SeasonEndDialog';

// The crystal ball draws on a canvas, which jsdom does not have.
vi.mock('../../src/ui/CrystalBall', () => ({ CrystalBall: () => null }));

const server = vi.hoisted(() => ({
  news: null as SeasonCoins | null,
  seen: vi.fn(),
}));

vi.mock('../../src/features/coins/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/coins/api')>()),
  useSeasonCoins: () => ({ data: server.news }),
  useSeasonCoinsSeen: () => ({ mutate: server.seen, isPending: false }),
}));

beforeAll(() => {
  // jsdom has the element, not its modal methods.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const autumn = { year: 2026, name: 'autumn' } as const;
// The texts below use plain spaces: jest-dom reads the non-breaking ones (before « ! », between
// thousands) as spaces.

function show(news: SeasonCoins, startingBalance = 100) {
  server.news = news;
  render(
    <MemoryRouter>
      <SeasonEndDialog orgId="org" startingBalance={startingBalance} />
    </MemoryRouter>,
  );
}

describe('SeasonEndDialog', () => {
  it('congratulates the first, gives the coins and says everyone starts again', () => {
    show({
      season: autumn,
      gold: 134,
      amount: 134,
      trophy: { rank: 1, podium: true, players: 8 },
    });
    const dialog = screen.getByRole('dialog', { name: 'Félicitations pour ta saison\u00a0!' });
    expect(dialog).toBeVisible();
    expect(dialog).toHaveTextContent('FIN DE LA SAISON · AUTOMNE 2026');
    expect(dialog).toHaveTextContent(
      "Ta boule d'automne grave tes 134 lauriers en or. Tu termines à la 1re place sur 8 !",
    );
    expect(dialog).toHaveTextContent('+134');
    expect(dialog).toHaveTextContent(
      'Tes lauriers en or deviennent 134 pièces, à dépenser dans la collection.',
    );
    expect(dialog).toHaveTextContent(
      "L'hiver commence : tout le monde repart à 100 lauriers verts. Bonne chance !",
    );
    expect(screen.getByRole('link', { name: 'Voir ma collection' })).toHaveAttribute(
      'href',
      '/o/org/collection',
    );

    fireEvent.click(screen.getByRole('button', { name: "C'est parti\u00a0!" }));
    expect(server.seen).toHaveBeenCalledWith(autumn);
  });

  it('says the rank of the others, numbers the French way', () => {
    show(
      {
        season: { year: 2027, name: 'summer' },
        gold: 1250,
        amount: 1250,
        trophy: { rank: 2, podium: true, players: 12 },
      },
      1000,
    );
    const dialog = screen.getByRole('dialog', { name: 'Félicitations pour ta saison\u00a0!' });
    expect(dialog).toHaveTextContent('FIN DE LA SAISON · ÉTÉ 2027');
    expect(dialog).toHaveTextContent(
      "Ta boule d'été grave tes 1 250 lauriers en or. Tu termines à la 2e place sur 12.",
    );
    expect(dialog).toHaveTextContent("L'automne commence : tout le monde repart à 1 000");
  });

  it('tells one who did not play: no ball, the coins all the same', () => {
    show({ season: { year: 2026, name: 'winter' }, gold: 100, amount: 100, trophy: null });
    const dialog = screen.getByRole('dialog', { name: "La saison d'hiver est terminée" });
    expect(dialog).toHaveTextContent(
      'Pas de boule cette fois : elle se gagne en pariant au moins une fois dans la saison.',
    );
    expect(dialog).toHaveTextContent('Tes lauriers en or deviennent 100 pièces');
    expect(dialog).toHaveTextContent('Le printemps commence');

    // Going to the collection closes it too, and marks it as seen.
    fireEvent.click(screen.getByRole('link', { name: 'Voir la collection' }));
    expect(server.seen).toHaveBeenCalledWith({ year: 2026, name: 'winter' });
  });

  it('shows nothing without news', () => {
    server.news = null;
    render(
      <MemoryRouter>
        <SeasonEndDialog orgId="org" startingBalance={100} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
