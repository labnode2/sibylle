// Briefs (« brèves »): la une runs the latest story as its headline, a brief in its presentation
// as well as a prono; « Articles » lists them under their own filter, where the newsroom finds
// « Nouvelle brève »; the form offers three presentations and previews the brief as la une shows
// it.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { Brief, BriefIn } from '../../src/features/briefs/api';
import { CreateBriefPage, EditBriefPage } from '../../src/features/briefs/BriefFormPage';
import { BriefPage } from '../../src/features/briefs/BriefPage';
import { PronoListPage } from '../../src/features/pronos/PronoListPage';
import type { FrontPage, FrontProno } from '../../src/features/une/api';
import { UnePage } from '../../src/features/une/UnePage';

const state = vi.hoisted(() => ({
  role: 'journalist' as 'reader' | 'journalist' | 'editor',
  page: undefined as unknown,
  briefs: [] as unknown[],
  drafts: [] as unknown[],
  scheduled: [] as unknown[],
  // Pages already loaded, for « ‹ » and « › »; one page of `briefs` without them.
  briefPages: null as unknown[][] | null,
  created: [] as unknown[],
  edited: [] as unknown[],
  brief: undefined as unknown,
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
vi.mock('../../src/features/pronos/Discussion', () => ({ Discussion: () => <p>La discussion</p> }));
vi.mock('../../src/features/pronos/ReactionBar', () => ({
  BriefReactions: () => <p>Les réactions</p>,
}));
vi.mock('../../src/features/pronos/ProposalsPanel', () => ({ ProposalsPanel: () => null }));
vi.mock('../../src/features/orgs/NewsroomPage', () => ({ NewsroomSwitcher: () => null }));
vi.mock('../../src/features/install/InstallButton', () => ({ InstallButton: () => null }));
vi.mock('../../src/ui/CrystalBall', () => ({ CrystalBall: () => null }));
vi.mock('../../src/features/notifications/api', () => ({
  useUnread: () => ({ data: undefined }),
  useReadBrief: () => undefined,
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
  useBriefList: (
    _orgId: string,
    { enabled = true, state: of = 'published' }: { enabled?: boolean; state?: string } = {},
  ) => {
    const pages =
      of === 'draft'
        ? [state.drafts]
        : of === 'scheduled'
          ? [state.scheduled]
          : (state.briefPages ?? [state.briefs]);
    return {
      isPending: false,
      hasNextPage: false,
      data: enabled ? { pages: pages.map((items) => ({ items })) } : undefined,
    };
  },
  useBrief: () => ({ data: state.brief, error: null }),
  useCreateBrief: () => ({
    mutate: (body: BriefIn) => state.created.push(body),
    isPending: false,
    error: null,
  }),
  useEditBrief: () => ({
    mutate: (body: unknown) => state.edited.push(body),
    isPending: false,
    error: null,
  }),
  useDeleteBrief: () => ({ mutate: vi.fn(), isPending: false }),
}));

afterEach(() => {
  cleanup();
  state.role = 'journalist';
  state.briefs = [];
  state.briefPages = null;
  state.created = [];
  state.drafts = [];
  state.scheduled = [];
  state.edited = [];
  state.brief = undefined;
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
    state: 'published',
    publish_at: null,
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
        state: 'published',
        publish_at: null,
      },
    ]);
  });

  const publication = () => screen.getByRole('radiogroup', { name: 'PUBLICATION' });

  it('schedules a brief at a time of Paris', () => {
    showForm();
    fireEvent.change(screen.getByLabelText('TITRE'), { target: { value: 'Le pot est vendredi' } });
    expect(screen.queryByLabelText(/DATE ET HEURE/)).toBeNull();
    fireEvent.click(within(publication()).getByRole('radio', { name: 'Programmer' }));
    fireEvent.change(screen.getByLabelText(/DATE ET HEURE/), {
      target: { value: '2027-01-08T09:30' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Programmer la brève' }));
    expect(state.created).toEqual([
      expect.objectContaining({ state: 'scheduled', publish_at: '2027-01-08T08:30:00.000Z' }),
    ]);
  });

  it('keeps a draft', () => {
    showForm();
    fireEvent.change(screen.getByLabelText('TITRE'), { target: { value: 'Pas encore prêt' } });
    fireEvent.click(within(publication()).getByRole('radio', { name: 'Brouillon' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));
    expect(state.created).toEqual([
      expect.objectContaining({ title: 'Pas encore prêt', state: 'draft', publish_at: null }),
    ]);
  });

  it('sends a reader back to la une', () => {
    state.role = 'reader';
    showForm();
    expect(screen.getByText('La une')).toBeInTheDocument();
  });
});

const mine = { ...hugo, id: 'me' };
const draft = brief('d1', 'Pas encore prêt', {
  state: 'draft',
  published_at: null,
  created_by: mine,
});
const waiting = brief('s1', 'Le pot est vendredi', {
  state: 'scheduled',
  publish_at: '2027-01-08T08:30:00Z',
  published_at: null,
});

describe('drafts and scheduled briefs', () => {
  it('lists the drafts first, tagged, and the scheduled ones under their tab', () => {
    state.briefs = [brief('coffee', 'La machine à café est réparée')];
    state.drafts = [draft];
    state.scheduled = [waiting];
    showList('journalist');
    const drafts = screen.getByRole('region', { name: 'MES BROUILLONS' });
    expect(within(drafts).getByRole('link', { name: /Pas encore prêt/ })).toHaveTextContent(
      'BROUILLON',
    );
    expect(screen.getAllByText('BROUILLON')).toHaveLength(1);
    expect(screen.queryByText('Le pot est vendredi')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'PROGRAMMÉES' }));
    expect(screen.getByRole('region', { name: /^VENDREDI 8 JANVIER/ })).toHaveTextContent(
      'BRÈVE · PAR HUGO · 09:30Le pot est vendredi',
    );
    expect(screen.queryByText('Pas encore prêt')).toBeNull();
    expect(screen.queryByText('La machine à café est réparée')).toBeNull();
  });

  it('shows a reader neither tab nor draft, whatever the address says', () => {
    state.briefs = [brief('coffee', 'La machine à café est réparée')];
    state.drafts = [draft];
    state.scheduled = [waiting];
    showList('reader', '/o/org/pronos?type=breves&filtre=programmees');
    expect(screen.queryByRole('button', { name: 'PROGRAMMÉES' })).toBeNull();
    expect(screen.queryByText('Pas encore prêt')).toBeNull();
    expect(screen.queryByText('Le pot est vendredi')).toBeNull();
    expect(screen.getByText('La machine à café est réparée')).toBeInTheDocument();
  });

  function showPage(shown: Brief, page: 'read' | 'edit') {
    state.brief = shown;
    render(
      <MemoryRouter initialEntries={['/o/org/breves/x']}>
        <Routes>
          <Route
            path="/o/:orgId/breves/:briefId"
            element={page === 'read' ? <BriefPage /> : <EditBriefPage />}
          />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('publishes a draft from its page, whose discussion is not open yet', () => {
    showPage(draft, 'read');
    expect(screen.getByText('BROUILLON')).toBeInTheDocument();
    expect(screen.queryByText('La discussion')).toBeNull();
    expect(screen.queryByText('Les réactions')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Publier maintenant' }));
    expect(state.edited).toEqual([{ state: 'published' }]);
  });

  it('has nothing left to publish on a published brief', () => {
    showPage(brief('coffee', 'La machine à café est réparée'), 'read');
    expect(screen.getByText('La discussion')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publier maintenant' })).toBeNull();
    cleanup();
    showPage(brief('coffee', 'La machine à café est réparée'), 'edit');
    expect(screen.queryByRole('radiogroup', { name: 'PUBLICATION' })).toBeNull();
  });

  it('lets only its author take a scheduled brief back as a draft', () => {
    const choices = () =>
      within(screen.getByRole('radiogroup', { name: 'PUBLICATION' }))
        .getAllByRole('radio')
        .map((radio) => radio.textContent);
    showPage(waiting, 'edit');
    expect(choices()).toEqual(['Maintenant', 'Programmer']);
    expect(screen.getByLabelText(/DATE ET HEURE/)).toHaveValue('2027-01-08T09:30');
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    cleanup();
    showPage({ ...waiting, created_by: mine }, 'edit');
    expect(choices()).toEqual(['Maintenant', 'Programmer', 'Brouillon']);
  });
});
