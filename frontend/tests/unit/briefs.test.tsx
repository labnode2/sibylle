// Briefs (« brèves »): la une runs the latest story as its headline, a brief in its presentation
// as well as a prono; « Articles » lists them under their own filter, where the newsroom finds
// « Nouvelle brève »; the form offers three presentations and previews the brief as la une shows
// it.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { Brief, BriefIn } from '../../src/features/briefs/api';
import { CreateBriefPage } from '../../src/features/briefs/BriefFormPage';
import { PronoListPage } from '../../src/features/pronos/PronoListPage';
import type { FrontPage, FrontProno } from '../../src/features/une/api';
import { UnePage } from '../../src/features/une/UnePage';

const state = vi.hoisted(() => ({
  role: 'journalist' as 'reader' | 'journalist' | 'editor',
  page: undefined as unknown,
  briefs: [] as unknown[],
  // Pages already loaded, for « ‹ » and « › »; one page of `briefs` without them.
  briefPages: null as unknown[][] | null,
  created: [] as unknown[],
}));

vi.mock('../../src/features/une/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/une/api')>()),
  useFrontPage: () => ({ data: state.page }),
}));
vi.mock('../../src/features/orgs/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/orgs/api')>()),
  useOrg: () => ({
    data: {
      id: 'org',
      title: 'La Gazette',
      edition_number: 305,
      charter: '',
      max_base_gain: 50,
      my_membership: {
        id: 'me',
        pseudo: 'Hugo',
        role: state.role,
        balance: 100,
        gold: 100,
        coins: 0,
      },
    },
  }),
}));
vi.mock('../../src/features/games/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/games/api')>()),
  useGames: () => ({ data: { scheduled: [] } }),
}));
vi.mock('../../src/features/pronos/ProposalsPanel', () => ({ ProposalsPanel: () => null }));
vi.mock('../../src/features/orgs/NewsroomPage', () => ({ NewsroomSwitcher: () => null }));
vi.mock('../../src/features/install/InstallButton', () => ({ InstallButton: () => null }));
vi.mock('../../src/ui/CrystalBall', () => ({ CrystalBall: () => null }));
vi.mock('../../src/features/notifications/api', () => ({
  useUnread: () => ({ data: undefined }),
  useBubbleEvents: () => undefined,
}));
vi.mock('../../src/features/pronos/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/pronos/api')>()),
  usePronoList: () => ({ isPending: false, hasNextPage: false, data: { pages: [{ items: [] }] } }),
  useSections: () => ({ data: [] }),
  useUpload: () => ({ mutate: vi.fn(), isPending: false, error: null }),
}));
vi.mock('../../src/features/briefs/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/briefs/api')>()),
  useBriefList: (_orgId: string, { enabled = true }: { enabled?: boolean } = {}) => ({
    isPending: false,
    hasNextPage: false,
    data: enabled
      ? { pages: (state.briefPages ?? [state.briefs]).map((items) => ({ items })) }
      : undefined,
  }),
  useCreateBrief: () => ({
    mutate: (body: BriefIn) => state.created.push(body),
    isPending: false,
    error: null,
  }),
  useEditBrief: () => ({ mutate: vi.fn(), isPending: false, error: null }),
}));

afterEach(() => {
  cleanup();
  state.role = 'journalist';
  state.briefs = [];
  state.briefPages = null;
  state.created = [];
});

const hugo = { id: 'hugo', pseudo: 'Hugo', avatar: null } as unknown as Brief['created_by'];

function brief(id: string, title: string, over: Partial<Brief> = {}): Brief {
  return {
    id,
    title,
    subtitle: null,
    description: null,
    layout: 'top',
    image_id: null,
    image_url: null,
    created_by: hugo,
    published_at: '2026-12-18T09:00:00Z',
    updated_at: '2026-12-18T09:00:00Z',
    message_count: 0,
    can_edit: true,
    ...over,
  };
}

const prono = (id: string, question: string) =>
  ({
    id,
    number: 1,
    kind: 'yes_no',
    question,
    section: { id: 'sport', name: 'Sport', position: 0 },
    created_by: hugo,
    state: 'open',
    closes_at: null,
    open_ended: true,
    bet_count: 0,
    pot: 0,
    message_count: 0,
    options: [],
    distribution: [],
  }) as unknown as FrontProno;

function showUne(page: Partial<FrontPage>) {
  state.page = {
    headline: null,
    stories: [],
    open_count: 0,
    to_designate: null,
    latest_results: [],
    leaderboard_top: [],
    leaderboard_period: 'all_time',
    editor_note: null,
    ...page,
  } satisfies FrontPage;
  render(
    <MemoryRouter initialEntries={['/o/org']}>
      <Routes>
        <Route path="/o/:orgId" element={<UnePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('la une', () => {
  it('runs a brief as its headline, in its presentation, then the other stories', () => {
    showUne({
      headline: {
        type: 'brief',
        published_at: '2026-12-18T10:00:00Z',
        brief: brief('coffee', 'La machine à café est réparée', {
          layout: 'cover',
          subtitle: 'Après trois semaines de panne',
          description: 'Le premier café est offert.',
          image_url: '/api/orgs/org/uploads/photo',
          message_count: 3,
        }),
      },
      stories: [
        {
          type: 'prono',
          published_at: '2026-12-18T09:00:00Z',
          prono: prono('rain', 'Il pleuvra dimanche ?'),
        },
        {
          type: 'brief',
          published_at: '2026-12-18T08:00:00Z',
          brief: brief('pot', 'Le pot est vendredi', { layout: 'side' }),
        },
      ],
      open_count: 1,
    });
    const headline = screen.getByRole('region', { name: 'À la une' });
    // Its discussion counted as a prono's is, once it has messages.
    expect(
      within(headline).getByText('À LA UNE · BRÈVE · PAR HUGO · 3 MESSAGES'),
    ).toBeInTheDocument();
    expect(
      within(headline).getByRole('heading', { name: 'La machine à café est réparée' }),
    ).toBeInTheDocument();
    expect(within(headline).getByText('Après trois semaines de panne')).toBeInTheDocument();
    expect(within(headline).getByText('Le premier café est offert.')).toBeInTheDocument();
    // The whole story opens the brief: one link, named by its title, and no other link.
    expect(within(headline).getAllByRole('link')).toHaveLength(1);
    expect(
      within(headline).getByRole('link', { name: 'La machine à café est réparée' }),
    ).toHaveAttribute('href', '/o/org/breves/coffee');
    expect(headline.querySelector('img')).toHaveAttribute('src', '/api/orgs/org/uploads/photo');

    // In « En bref », the prono and the older brief, each leading to its page.
    const briefs = screen.getByRole('region', { name: 'EN BREF' });
    expect(within(briefs).getAllByRole('link', { name: /Il pleuvra dimanche/ })[0]).toHaveAttribute(
      'href',
      '/o/org/pronos/rain',
    );
    expect(within(briefs).getByRole('link', { name: 'Le pot est vendredi' })).toHaveAttribute(
      'href',
      '/o/org/breves/pot',
    );
  });

  it('shows « En bref » four stories at a time', () => {
    const stories = Array.from({ length: 7 }, (_, n) => ({
      type: 'brief' as const,
      published_at: '2026-12-18T08:00:00Z',
      brief: brief(`b${n}`, `Brève numéro ${n + 1}`),
    }));
    showUne({ headline: stories[0]!, stories: stories.slice(1), open_count: 0 });
    const briefs = screen.getByRole('region', { name: 'EN BREF' });
    const shown = () =>
      within(briefs)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent);
    const pages = within(briefs).getByRole('navigation', { name: 'Pages de « En bref »' });
    // The first one is also beside the games on a phone; on a computer it opens « En bref ».
    expect(shown()).toEqual([2, 3, 4, 5].map((n) => `Brève numéro ${n}`));
    expect(within(pages).getByRole('button', { name: 'Page précédente' })).toBeDisabled();

    fireEvent.click(within(pages).getByRole('button', { name: 'Page suivante' }));
    expect(shown()).toEqual(['Brève numéro 6', 'Brève numéro 7']);
    expect(within(pages).getByRole('button', { name: 'Page suivante' })).toBeDisabled();
    fireEvent.click(within(pages).getByRole('button', { name: 'Page précédente' }));
    expect(shown()).toHaveLength(4);
  });

  it('counts the latest results among the four of « En bref », by date', () => {
    const at = (hour: number) => `2026-12-18T${String(hour).padStart(2, '0')}:00:00Z`;
    const story = (n: number, hour: number) => ({
      type: 'brief' as const,
      published_at: at(hour),
      brief: brief(`b${n}`, `Brève numéro ${n}`),
    });
    const result = (id: string, question: string, hour: number) => ({
      prono: prono(id, question),
      result: 'Oui',
      resolved_at: at(hour),
      my_outcome: null,
      my_payout: null,
      my_in_coins: null,
    });
    showUne({
      headline: story(0, 10),
      stories: [story(1, 8), story(2, 6), story(3, 4), story(4, 2)],
      latest_results: [
        result('r1', 'A-t-il plu lundi ?', 9),
        result('r2', 'Le pot a-t-il eu lieu ?', 5),
        result('r3', 'Le train était-il à l’heure ?', 1),
      ],
      open_count: 0,
    });
    const briefs = screen.getByRole('region', { name: 'EN BREF' });
    // A card's name: its text, or the title that names a brief's link (laid over the story).
    const cards = () =>
      within(briefs)
        .getAllByRole('link')
        .map((link) => {
          const by = link.getAttribute('aria-labelledby');
          return (by ? document.getElementById(by)?.textContent : link.textContent) ?? '';
        });
    expect(cards()).toEqual([
      expect.stringContaining('A-t-il plu lundi ?'),
      expect.stringContaining('Brève numéro 1'),
      expect.stringContaining('Brève numéro 2'),
      expect.stringContaining('Le pot a-t-il eu lieu ?'),
    ]);
    fireEvent.click(within(briefs).getByRole('button', { name: 'Page suivante' }));
    expect(cards()).toEqual([
      expect.stringContaining('Brève numéro 3'),
      expect.stringContaining('Brève numéro 4'),
      expect.stringContaining('Le train était-il à l’heure ?'),
    ]);
  });

  it('says a result won after its season closed came in coins', () => {
    const won = (id: string, question: string, coins: boolean) => ({
      prono: prono(id, question),
      result: 'Oui',
      resolved_at: '2026-12-22T09:00:00Z',
      my_outcome: 'won' as const,
      my_payout: 40,
      my_in_coins: coins,
    });
    showUne({
      latest_results: [
        won('r1', 'A-t-il neigé ?', true),
        won('r2', 'Le pot a-t-il eu lieu ?', false),
      ],
      open_count: 0,
    });
    expect(screen.getByText('RÉSULTAT : Oui · GAGNÉ · +40 PIÈCES')).toBeInTheDocument();
    expect(screen.getByText('RÉSULTAT : Oui · GAGNÉ · +40 LAURIERS')).toBeInTheDocument();
  });

  it('has no arrows in « En bref » with four stories or fewer', () => {
    const stories = Array.from({ length: 5 }, (_, n) => ({
      type: 'brief' as const,
      published_at: '2026-12-18T08:00:00Z',
      brief: brief(`b${n}`, `Brève numéro ${n + 1}`),
    }));
    showUne({ headline: stories[0]!, stories: stories.slice(1), open_count: 0 });
    expect(screen.queryByRole('navigation', { name: 'Pages de « En bref »' })).toBeNull();
  });

  it('runs a prono as its headline when it is the latest story', () => {
    showUne({
      headline: {
        type: 'prono',
        published_at: '2026-12-18T10:00:00Z',
        prono: prono('rain', 'Il pleuvra dimanche ?'),
      },
      stories: [
        {
          type: 'brief',
          published_at: '2026-12-18T08:00:00Z',
          brief: brief('pot', 'Le pot est vendredi'),
        },
      ],
      open_count: 1,
    });
    expect(screen.getByRole('link', { name: 'Je pronostique' })).toHaveAttribute(
      'href',
      '/o/org/pronos/rain',
    );
    expect(screen.getAllByRole('link', { name: 'Le pot est vendredi' }).length).toBeGreaterThan(0);
  });
});

function showList(role: typeof state.role, entry = '/o/org/pronos?type=breves') {
  state.role = role;
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/o/:orgId/pronos" element={<PronoListPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const choice = (name: string) =>
  within(screen.getByRole('group', { name: 'Pronos ou brèves' })).getByRole('button', { name });

describe('« Articles »', () => {
  it('opens on the pronos, their filters and « Nouveau prono »', () => {
    showList('journalist', '/o/org/pronos');
    expect(screen.getByRole('heading', { name: 'Les articles' })).toBeInTheDocument();
    expect(choice('Pronos')).toHaveAttribute('aria-pressed', 'true');
    expect(choice('Brèves')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'OUVERTS' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('link', { name: 'Nouveau prono' })).toHaveAttribute(
      'href',
      '/o/org/pronos/nouveau',
    );
    expect(screen.queryByRole('link', { name: 'Nouvelle brève' })).toBeNull();

    // The briefs: their list and « Nouvelle brève », without the pronos' filters.
    fireEvent.click(choice('Brèves'));
    expect(choice('Brèves')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('group', { name: 'Filtrer les pronos' })).toBeNull();
    expect(screen.getByText("Aucune brève pour l'instant.")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Nouvelle brève' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Nouveau prono' })).toBeNull();
  });

  it('lists the briefs by day, and the newsroom writes one', () => {
    state.briefs = [
      brief('coffee', 'La machine à café est réparée', {
        subtitle: 'Après trois semaines de panne',
        published_at: '2026-12-18T09:00:00Z',
      }),
      brief('pot', 'Le pot est vendredi', {
        published_at: '2026-12-18T07:30:00Z',
        message_count: 1,
      }),
      brief('foot', 'Le baby-foot change de salle', { published_at: '2026-12-17T16:00:00Z' }),
    ];
    showList('journalist');
    // Each day between two rules, its briefs under it, each at its time.
    const days = screen.getAllByRole('heading', { level: 2 });
    expect(days.map((day) => day.textContent)).toEqual([
      expect.stringMatching(/^VENDREDI 18 DÉCEMBRE/),
      expect.stringMatching(/^JEUDI 17 DÉCEMBRE/),
    ]);
    const friday = screen.getByRole('region', { name: /^VENDREDI 18 DÉCEMBRE/ });
    expect(within(friday).getAllByRole('link')).toHaveLength(2);
    expect(within(friday).getByText('BRÈVE · PAR HUGO · 10:00')).toBeInTheDocument();
    expect(within(friday).getByText('BRÈVE · PAR HUGO · 08:30 · 1 MESSAGE')).toBeInTheDocument();
    expect(choice('Brèves')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('link', { name: /La machine à café est réparée/ })).toHaveAttribute(
      'href',
      '/o/org/breves/coffee',
    );
    expect(screen.getByText('Après trois semaines de panne')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Nouvelle brève' })).toHaveAttribute(
      'href',
      '/o/org/breves/nouvelle',
    );
  });

  it('shows five at a time, « ‹ » and « › » going from page to page', () => {
    const titles = Array.from({ length: 6 }, (_, n) => `Brève numéro ${n + 1}`);
    state.briefPages = [
      titles.slice(0, 5).map((title, n) => brief(`b${n}`, title)),
      [brief('b5', titles[5]!)],
    ];
    showList('journalist');
    const previous = screen.getByRole('button', { name: 'Page précédente' });
    const next = screen.getByRole('button', { name: 'Page suivante' });
    expect(previous).toBeDisabled();
    expect(screen.getAllByRole('link', { name: /Brève numéro/ })).toHaveLength(5);

    fireEvent.click(next);
    expect(screen.getAllByRole('link', { name: /Brève numéro/ }).map((l) => l.textContent)).toEqual(
      [expect.stringContaining('Brève numéro 6')],
    );
    expect(next).toBeDisabled();
    fireEvent.click(previous);
    expect(screen.getAllByRole('link', { name: /Brève numéro/ })).toHaveLength(5);

    // Another choice starts again from the first page.
    fireEvent.click(next);
    fireEvent.click(choice('Pronos'));
    fireEvent.click(choice('Brèves'));
    expect(screen.getAllByRole('link', { name: /Brève numéro/ })).toHaveLength(5);
  });

  it('lets a reader read the briefs and propose a prono, nothing more', () => {
    showList('reader');
    expect(screen.queryByRole('link', { name: 'Nouvelle brève' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Proposer' })).toBeNull();
    fireEvent.click(choice('Pronos'));
    expect(screen.getByRole('link', { name: 'Proposer' })).toBeInTheDocument();
  });
});

describe('« Nouvelle brève »', () => {
  function showForm() {
    render(
      <MemoryRouter initialEntries={['/o/org/breves/nouvelle']}>
        <Routes>
          <Route path="/o/:orgId/breves/nouvelle" element={<CreateBriefPage />} />
          <Route path="/o/:orgId" element={<p>La une</p>} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('offers three presentations and previews the brief as la une shows it', () => {
    showForm();
    const layouts = screen.getByRole('group', { name: 'PRÉSENTATION' });
    const radios = within(layouts).getAllByRole('radio');
    expect(radios.map((radio) => radio.closest('label')!.textContent)).toEqual([
      "En têteL'image au-dessus du texte",
      "À côtéL'image à gauche du texte",
      "En fondLe titre posé sur l'image",
    ]);
    expect(within(layouts).getByRole('radio', { name: /En tête/ })).toBeChecked();

    const preview = screen.getByRole('region', { name: 'APERÇU À LA UNE' });
    expect(within(preview).getByRole('heading', { name: 'Le titre de ta brève' })).toBeVisible();
    fireEvent.change(screen.getByLabelText('TITRE'), {
      target: { value: 'La machine à café est réparée' },
    });
    fireEvent.change(screen.getByLabelText('SOUS-TITRE (FACULTATIF)'), {
      target: { value: 'Après trois semaines de panne' },
    });
    fireEvent.click(within(layouts).getByRole('radio', { name: /En fond/ }));
    expect(
      within(preview).getByRole('heading', { name: 'La machine à café est réparée' }),
    ).toBeInTheDocument();
    expect(within(preview).getByText('BRÈVE · PAR HUGO')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Publier la brève' }));
    expect(state.created).toEqual([
      {
        title: 'La machine à café est réparée',
        subtitle: 'Après trois semaines de panne',
        description: null,
        image_id: null,
        layout: 'cover',
      },
    ]);
  });

  it('sends a reader back to la une', () => {
    state.role = 'reader';
    showForm();
    expect(screen.getByText('La une')).toBeInTheDocument();
  });
});
