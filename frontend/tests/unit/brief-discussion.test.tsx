// A brief's discussion: under the brief, the same as under a prono (its messages, « J'aime »,
// the composer), on the brief's own thread; opening the brief reads its notifications.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { Brief, BriefDetail } from '../../src/features/briefs/api';
import { BriefPage } from '../../src/features/briefs/BriefPage';
import type { Message, Thread } from '../../src/features/pronos/api';

const spies = vi.hoisted(() => ({
  like: vi.fn(),
  write: vi.fn(),
  readBrief: vi.fn(),
  threads: [] as Thread[],
}));

vi.mock('../../src/ui/PixelImage', () => ({ PixelImage: () => null }));
vi.mock('../../src/ui/Toaster', () => ({ toast: { success: vi.fn() } }));
vi.mock('../../src/features/admin/api', () => ({ useMembers: () => ({ data: [] }) }));
vi.mock('../../src/features/notifications/api', () => ({
  useReadBrief: (orgId: string, briefId: string) => spies.readBrief(orgId, briefId),
}));
vi.mock('../../src/features/orgs/api', () => ({
  useOrg: () => ({ data: { my_membership: { id: 'cami', role: 'reader' } } }),
}));

const hugo = { id: 'hugo', pseudo: 'Hugo', avatar: null } as unknown as Brief['created_by'];
const coffee: BriefDetail = {
  id: 'coffee',
  title: 'La machine à café est réparée',
  subtitle: null,
  description: 'Le premier café est offert.',
  layout: 'top',
  image_id: null,
  image_url: null,
  created_by: hugo,
  state: 'published',
  publish_at: null,
  published_at: '2026-12-18T09:00:00Z',
  updated_at: '2026-12-18T09:00:00Z',
  message_count: 1,
  can_edit: false,
  reactions: {},
  my_reactions: [],
  reactors: {},
};
const message: Message = {
  id: 'm1',
  author: hugo,
  body: 'Enfin !',
  mentions: [],
  created_at: '2026-12-18T09:05:00Z',
  likes: 1,
  liked: false,
  likers: ['Léo'],
  can_delete: false,
};

vi.mock('../../src/features/briefs/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/briefs/api')>()),
  useBrief: () => ({ data: coffee, error: null }),
  useBriefReact: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteBrief: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('../../src/features/pronos/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/pronos/api')>()),
  useMessages: (_orgId: string, thread: Thread) => {
    spies.threads.push(thread);
    return { isPending: false, hasNextPage: false, data: { pages: [{ items: [message] }] } };
  },
  useDiscussion: () => ({
    like: { mutate: spies.like, isPending: false },
    remove: { mutate: vi.fn(), isPending: false },
    write: { mutate: spies.write, isPending: false, error: null },
  }),
}));

afterEach(() => {
  cleanup();
  spies.like.mockReset();
  spies.write.mockReset();
  spies.readBrief.mockReset();
  spies.threads = [];
});

function show() {
  render(
    <MemoryRouter initialEntries={['/o/org/breves/coffee']}>
      <Routes>
        <Route path="/o/:orgId/breves/:briefId" element={<BriefPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('a brief’s discussion', () => {
  it('sits under the brief, as under a prono, on the brief’s own thread', () => {
    show();
    const discussion = screen.getByRole('region', { name: 'La discussion' });
    // Its number of messages beside its title, as under a prono.
    const title = within(discussion).getByRole('heading', { name: 'La discussion' });
    expect(title.nextElementSibling).toHaveTextContent('1');
    expect(within(discussion).getByText('Enfin !')).toBeInTheDocument();
    expect(within(discussion).getByText('Aimé par Léo')).toBeInTheDocument();
    expect(spies.threads.at(-1)).toEqual({ kind: 'brief', id: 'coffee' });
    // Opening it reads its notifications.
    expect(spies.readBrief).toHaveBeenCalledWith('org', 'coffee');
  });

  it('likes a message and writes a new one', () => {
    show();
    const discussion = screen.getByRole('region', { name: 'La discussion' });
    fireEvent.click(within(discussion).getByRole('button', { name: /J'aime/ }));
    expect(spies.like).toHaveBeenCalledWith({ id: 'm1', on: true });

    const box = within(discussion).getByRole('combobox');
    fireEvent.change(box, { target: { value: 'Je ramène les croissants', selectionStart: 24 } });
    fireEvent.click(within(discussion).getByRole('button', { name: 'Publier' }));
    expect(spies.write).toHaveBeenCalledWith(
      { body: 'Je ramène les croissants', mentions: [] },
      expect.anything(),
    );
  });
});
