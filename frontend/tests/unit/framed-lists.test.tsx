// The lists and rankings show each member's avatar in the frame and with the animation of their
// press card, chosen in « Ma collection », as the card does: here the full ranking. In a list the
// avatar keeps its place, framed or not, so that the pseudos line up.
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import { LeaderboardPage } from '../../src/features/leaderboard/LeaderboardPage';
import { FramedAvatar, MemberAvatar } from '../../src/ui/FramedAvatar';

// The avatars draw on a canvas, which jsdom does not have: an avatar stands here as a mark of its
// pixels and its size.
vi.mock('../../src/ui/PixelImage', () => ({
  PixelImage: ({ image, size }: { image: { pixels: string }; size: number }) => (
    <i data-testid={`avatar-${image.pixels}`} data-size={size} />
  ),
}));

const avatar = (pixels: string) => ({ size: 16, palette: 'base-v1', pixels }) as const;
const row = (rank: number, pseudo: string, looks: { frame?: string; animation?: string }) => ({
  rank,
  member: { id: pseudo, pseudo, avatar: avatar(pseudo), ...looks },
  value: 200 - rank,
  is_me: false,
  streak: 0,
});

vi.mock('../../src/features/leaderboard/api', () => ({
  useLeaderboard: () => ({
    isPending: false,
    data: {
      period_label: 'all_time',
      rows: [
        row(1, 'Cami', { frame: 'frame-vine', animation: 'animation-sparkles' }),
        row(2, 'Hugo', { frame: 'frame-gold' }),
        row(3, 'Léo', {}),
      ],
    },
  }),
  useCurrentSeason: () => ({ data: undefined }),
}));

afterEach(cleanup);

/** The box the avatar takes in its line, around the frame and the animation. */
function place(avatar: HTMLElement): HTMLElement {
  return avatar.closest<HTMLElement>('[class*="compact"]')!;
}

describe('the full ranking', () => {
  it('shows each avatar in the frame and with the animation of its press card', () => {
    render(
      <MemoryRouter>
        <LeaderboardPage />
      </MemoryRouter>,
    );
    const cami = within(screen.getByRole('row', { name: /Cami/ })).getByTestId('avatar-Cami');
    const framed = cami.parentElement!;
    expect(framed.className).toMatch(/vine/);
    const animated = framed.parentElement!;
    expect(animated.className).toMatch(/sparkles/);
    expect(animated.querySelectorAll('[class*="spark"][aria-hidden="true"]')).toHaveLength(4);

    const hugo = within(screen.getByRole('row', { name: /Hugo/ })).getByTestId('avatar-Hugo');
    // A frame without an animation: nothing between the frame and the avatar's place.
    expect(hugo.parentElement!.className).toMatch(/gold/);
    expect(hugo.parentElement!.parentElement).toBe(place(hugo));

    // Without a frame nor an animation, the avatar alone.
    const leo = within(screen.getByRole('row', { name: /Léo/ })).getByTestId('avatar-Léo');
    expect(leo.parentElement).toBe(place(leo));

    // Framed or not, each avatar takes the same place in its line, at the ranking's size.
    for (const each of [cami, hugo, leo]) {
      expect(each.dataset.size).toBe('32');
      expect([place(each).style.width, place(each).style.height]).toEqual(['32px', '32px']);
    }
  });
});

describe('MemberAvatar', () => {
  it('leaves out a frame or an animation it does not know', () => {
    render(
      <MemberAvatar
        member={{ avatar: avatar('Zoé'), frame: 'frame-unknown', animation: null }}
        size={28}
      />,
    );
    const zoe = screen.getByTestId('avatar-Zoé');
    expect(zoe.parentElement).toBe(place(zoe));
    expect(place(zoe).style.width).toBe('28px');
  });
});

describe('the Christmas frame', () => {
  it('is sized on the avatar it goes around', () => {
    render(<FramedAvatar image={avatar('Iris')} frame="frame-christmas" size={96} />);
    const framed = screen.getByTestId('avatar-Iris').parentElement!;
    expect(framed.className).toMatch(/christmas/);
    expect(framed.style.getPropertyValue('--avatar-size')).toBe('96px');
  });
});

describe('the flowers animation', () => {
  it("grows three flowers at the feet of the avatar, bigger around the press card's", () => {
    render(<FramedAvatar image={avatar('Iris')} animation="animation-flowers" size={96} />);
    const garden = screen.getByTestId('avatar-Iris').parentElement!;
    expect(garden.className).toMatch(/blossom/);
    expect(garden.querySelectorAll('[class*="bloom"][aria-hidden="true"]')).toHaveLength(3);
    expect(garden.style.getPropertyValue('--flower-px')).toBe('3px');
    cleanup();

    render(
      <MemberAvatar
        member={{ avatar: avatar('Iris'), animation: 'animation-flowers' }}
        size={32}
      />,
    );
    const small = screen.getByTestId('avatar-Iris').parentElement!;
    expect(small.style.getPropertyValue('--flower-px')).toBe('1px');
  });
});
