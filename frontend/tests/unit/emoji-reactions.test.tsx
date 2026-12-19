// Reactions with any emoji (research.md J21), under a prono and under a brief: the five quick
// reactions always first, then the other emojis given, in the order first given; the mouse
// resting on one, a long press or the keyboard shows who gave it; « Ajouter une réaction » opens
// the picker, which searches the French names and keywords, remembers the emojis used last and
// the skin tone, and takes an emoji typed with a phone's keyboard.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import { BriefReactions, LONG_PRESS, PronoReactions } from '../../src/features/pronos/ReactionBar';
import { QUICK_REACTIONS, shownReactions } from '../../src/features/pronos/reactions';
import {
  MAX_VERSION,
  normalize,
  prepare,
  search,
  typedEmojis,
  type RawEmoji,
} from '../../src/ui/emoji/data';

type Given = {
  reactions: Record<string, number>;
  my_reactions: string[];
  reactors: Record<string, string[]>;
};

const server = vi.hoisted(() => ({
  prono: { data: undefined as undefined | Given },
  brief: { data: undefined as undefined | Given },
  react: vi.fn(),
  reactBrief: vi.fn(),
}));

vi.mock('../../src/features/pronos/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/pronos/api')>()),
  useProno: () => server.prono,
  useReact: () => ({ mutate: server.react, isPending: false }),
}));
vi.mock('../../src/features/briefs/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/briefs/api')>()),
  useBrief: () => server.brief,
  useBriefReact: () => ({ mutate: server.reactBrief, isPending: false }),
}));

// The picker's screens draw a few emojis: jsdom takes seconds to search 1 900 buttons.
const few = vi.hoisted(() => [
  { emoji: '😀', label: 'visage rieur', group: 0, version: 1 },
  { emoji: '🤨', label: 'visage avec les sourcils relevés', group: 0, version: 5 },
  {
    emoji: '👋',
    label: 'signe de la main',
    group: 1,
    version: 0.6,
    skins: ['👋🏻', '👋🏼', '👋🏽', '👋🏾', '👋🏿'].map((emoji, i) => ({ emoji, tone: i + 1, version: 1 })),
  },
  { emoji: '🐙', label: 'pieuvre', tags: ['mollusque'], group: 3, version: 0.6 },
  { emoji: '🎰', label: 'machine à sous', tags: ['jeu'], group: 6, version: 0.6 },
]);
vi.mock('../../src/ui/emoji/data', async (importOriginal) => {
  const data = await importOriginal<typeof import('../../src/ui/emoji/data')>();
  return { ...data, loadEmojis: () => Promise.resolve(data.prepare(few)) };
});

beforeEach(() => {
  localStorage.clear();
  server.react.mockReset();
  server.reactBrief.mockReset();
  server.prono.data = { reactions: {}, my_reactions: [], reactors: {} };
  server.brief.data = { reactions: {}, my_reactions: [], reactors: {} };
  // jsdom has neither a modal dialog nor scrolling.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe('the emojis of the picker', () => {
  const raw: RawEmoji[] = [
    {
      emoji: '👋',
      label: 'signe de la main',
      tags: ['coucou', 'salut'],
      group: 1,
      version: 0.6,
      skins: [1, 2, 3, 4, 5].map((tone) => ({
        emoji: `👋${String.fromCodePoint(0x1f3fa + tone)}`,
        tone,
        version: 1,
      })),
    },
    { emoji: '❤️', label: 'cœur rouge', tags: ['amour'], group: 8, version: 0.6 },
    { emoji: '😍', label: 'visage souriant aux yeux en forme de cœur', group: 0, version: 0.6 },
    { emoji: '🏻', label: 'peau claire', group: 2, version: 1 }, // a component
    { emoji: '🇦', label: 'indicateur régional A', version: 0 }, // no group
    { emoji: '🫩', label: 'visage avec des cernes', group: 0, version: 16 },
  ];

  it('leaves out the components, the letters of flags and the emojis too new for most phones', () => {
    expect(MAX_VERSION).toBe(15);
    expect(prepare(raw).map((e) => e.emoji)).toEqual(['👋', '❤️', '😍']);
    expect(prepare(raw)[0]!.skins).toEqual(['👋🏻', '👋🏼', '👋🏽', '👋🏾', '👋🏿']);
  });

  it('finds the names and keywords, with or without accents, names first', () => {
    const emojis = prepare(raw);
    expect(normalize('Cœur ÉCLAIR')).toBe('coeur eclair');
    expect(search(emojis, 'coeur').map((e) => e.emoji)).toEqual(['❤️', '😍']);
    expect(search(emojis, 'amour').map((e) => e.emoji)).toEqual(['❤️']);
    expect(search(emojis, 'main salut').map((e) => e.emoji)).toEqual(['👋']);
    expect(search(emojis, '  ')).toEqual([]);
  });

  it('takes the emojis typed in the search, whatever they are', () => {
    expect(typedEmojis('🫩 et 👍🏽 👨‍👩‍👧 🫩')).toEqual(['🫩', '👍🏽', '👨‍👩‍👧']);
    expect(typedEmojis('chat')).toEqual([]);
  });

  it('loads every emoji in French, the five quick ones among them', async () => {
    const data =
      await vi.importActual<typeof import('../../src/ui/emoji/data')>('../../src/ui/emoji/data');
    const emojis = await data.loadEmojis();
    expect(emojis.length).toBeGreaterThan(1800);
    for (const { emoji } of QUICK_REACTIONS) {
      expect(emojis.some((e) => e.emoji === emoji)).toBe(true);
    }
  });
});

describe('the reaction bar', () => {
  it('shows the quick reactions first, then the other emojis in the order given', () => {
    expect(shownReactions({ '🐙': 2, '💪': 1, '👍🏽': 1 })).toEqual([
      '🎰',
      '💪',
      '🙌',
      '🤨',
      '😬',
      '🐙',
      '👍🏽',
    ]);
    server.prono.data = {
      reactions: { '🐙': 2, '💪': 1 },
      my_reactions: ['🐙'],
      reactors: { '🐙': ['Léo'], '💪': ['Léo'] },
    };
    render(<PronoReactions orgId="o1" pronoId="p1" />);
    const bar = screen.getByRole('group', { name: 'Réactions' });
    expect(
      within(bar)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual([
      'Jackpot (0)',
      'Yes ! (1)',
      'Enfin ! (0)',
      'Sérieux ? (0)',
      'Malaise (0)',
      '🐙 (2)',
      'Ajouter une réaction',
    ]);
    expect(within(bar).getByRole('button', { name: '🐙 (2)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('adds a reaction with one press and takes it back with a second', async () => {
    server.prono.data = { reactions: { '🐙': 1 }, my_reactions: ['🐙'], reactors: { '🐙': [] } };
    render(<PronoReactions orgId="o1" pronoId="p1" />);
    await userEvent.click(screen.getByRole('button', { name: 'Jackpot (0)' }));
    expect(server.react).toHaveBeenLastCalledWith({ emoji: '🎰', on: true });
    await userEvent.click(screen.getByRole('button', { name: '🐙 (1)' }));
    expect(server.react).toHaveBeenLastCalledWith({ emoji: '🐙', on: false });
  });

  it('reacts with any emoji from the picker, found by its name', async () => {
    render(<PronoReactions orgId="o1" pronoId="p1" />);
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter une réaction' }));
    const picker = screen.getByRole('dialog', { name: 'Réagir avec un emoji' });
    const field = within(picker).getByRole('searchbox', { name: 'Chercher un emoji' });
    expect(field).toHaveFocus();
    expect(await within(picker).findByRole('region', { name: 'Animaux et nature' })).toBeVisible();

    await userEvent.type(field, 'pieuvre');
    await userEvent.click(within(picker).getByRole('button', { name: 'pieuvre' }));
    expect(server.react).toHaveBeenLastCalledWith({ emoji: '🐙', on: true });
    expect(picker).not.toHaveAttribute('open');

    // It comes first among the recent ones next time; Enter takes the first result.
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter une réaction' }));
    const recent = await within(picker).findByRole('region', { name: 'Récents' });
    expect(within(recent).getByRole('button', { name: 'pieuvre' })).toBeVisible();
    await userEvent.type(within(picker).getByRole('searchbox'), 'machine à sous{Enter}');
    expect(server.react).toHaveBeenLastCalledWith({ emoji: '🎰', on: true });
  });

  it('keeps the skin tone chosen, and takes an emoji typed with the keyboard', async () => {
    render(<PronoReactions orgId="o1" pronoId="p1" />);
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter une réaction' }));
    const picker = screen.getByRole('dialog');
    await within(picker).findByRole('region', { name: 'Smileys et émotions' });
    await userEvent.click(within(picker).getByRole('button', { name: 'Peau foncée' }));
    expect(within(picker).getByRole('button', { name: 'Peau foncée' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const field = within(picker).getByRole('searchbox');
    await userEvent.type(field, 'signe de la main');
    expect(within(picker).getByRole('button', { name: 'signe de la main' })).toHaveTextContent(
      '👋🏿',
    );

    await userEvent.clear(field);
    await userEvent.type(field, '🫩');
    await userEvent.click(within(picker).getByRole('button', { name: '🫩' }));
    expect(server.react).toHaveBeenLastCalledWith({ emoji: '🫩', on: true });
  });

  it('moves from emoji to emoji with the arrows', async () => {
    render(<PronoReactions orgId="o1" pronoId="p1" />);
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter une réaction' }));
    const picker = screen.getByRole('dialog');
    const smileys = await within(picker).findByRole('region', { name: 'Smileys et émotions' });
    const [first, second] = within(smileys).getAllByRole('button');
    await userEvent.keyboard('{ArrowDown}');
    expect(first).toHaveFocus();
    expect(second).toHaveAttribute('tabindex', '-1');
    await userEvent.keyboard('{ArrowRight}');
    expect(second).toHaveFocus();
    expect(second).toHaveAttribute('tabindex', '0');
    await userEvent.keyboard('{Enter}');
    expect(server.react).toHaveBeenLastCalledWith({ emoji: second!.textContent, on: true });
  });

  it('shows who gave an emoji while the mouse rests on it', async () => {
    server.prono.data = {
      reactions: { '🎰': 3, '🐙': 1 },
      my_reactions: ['🎰'],
      reactors: { '🎰': ['Cami', 'Léo'], '🐙': ['Hugo'] },
    };
    render(<PronoReactions orgId="o1" pronoId="p1" />);
    const user = userEvent.setup();
    const jackpot = screen.getByRole('button', { name: 'Jackpot (3)' });
    await user.hover(jackpot);
    const tip = await screen.findByRole('tooltip');
    expect(tip).toHaveTextContent('🎰JackpotToi, Cami et Léo');
    // Screen readers hear it with the button.
    expect(jackpot).toHaveAttribute('aria-describedby', tip.id);
    await user.unhover(jackpot);
    expect(screen.queryByRole('tooltip')).toBeNull();

    await user.hover(screen.getByRole('button', { name: '🐙 (1)' }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('🐙Hugo');
    await user.hover(screen.getByRole('button', { name: 'Enfin ! (0)' }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      "🙌Enfin !Personne pour l'instant",
    );
  });

  it('shows who on a long press, which gives no reaction', async () => {
    server.prono.data = { reactions: { '💪': 1 }, my_reactions: [], reactors: { '💪': ['Zoé'] } };
    render(<PronoReactions orgId="o1" pronoId="p1" />);
    const user = userEvent.setup();
    const yes = screen.getByRole('button', { name: 'Yes ! (1)' });
    await user.pointer({ keys: '[TouchA>]', target: yes });
    await new Promise((done) => setTimeout(done, LONG_PRESS + 50));
    expect(screen.getByRole('tooltip')).toHaveTextContent('💪Yes !Zoé');
    await user.pointer({ keys: '[/TouchA]', target: yes });
    expect(server.react).not.toHaveBeenCalled();
    expect(screen.getByRole('tooltip')).toBeVisible();

    // The next press closes it, and a short one reacts.
    await user.click(yes);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(server.react).toHaveBeenLastCalledWith({ emoji: '💪', on: true });
  });

  it('shows who to the keyboard, and Escape hides it', async () => {
    const many = [
      'Ana',
      'Bob',
      'Cami',
      'Dan',
      'Eli',
      'Fay',
      'Gus',
      'Hugo',
      'Inès',
      'Jo',
      'Kim',
      'Léo',
    ];
    server.prono.data = { reactions: { '🎰': 12 }, my_reactions: [], reactors: { '🎰': many } };
    render(<PronoReactions orgId="o1" pronoId="p1" />);
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Jackpot (12)' })).toHaveFocus();
    expect(screen.getByRole('tooltip')).toHaveTextContent(
      'Ana, Bob, Cami, Dan, Eli, Fay, Gus, Hugo, Inès et 3 autres',
    );
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('reacts under a brief the same way', async () => {
    server.brief.data = {
      reactions: { '🐙': 2 },
      my_reactions: [],
      reactors: { '🐙': ['Cami', 'Léo'] },
    };
    render(<BriefReactions orgId="o1" briefId="b1" />);
    const bar = screen.getByRole('group', { name: 'Réactions' });
    expect(
      within(bar)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual([
      'Jackpot (0)',
      'Yes ! (0)',
      'Enfin ! (0)',
      'Sérieux ? (0)',
      'Malaise (0)',
      '🐙 (2)',
      'Ajouter une réaction',
    ]);
    await userEvent.click(within(bar).getByRole('button', { name: '🐙 (2)' }));
    expect(server.reactBrief).toHaveBeenLastCalledWith({ emoji: '🐙', on: true });
    expect(server.react).not.toHaveBeenCalled();
  });
});
