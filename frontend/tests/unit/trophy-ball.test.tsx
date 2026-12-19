// A season's ball is engraved with the gold laurels of the season's end: pixel digits on a plaque
// under the ball, at the ball's own pixel size, the groups of thousands set apart; the plaque
// widens for long scores and the ball stays centred on it. The plaque is gold for the first,
// silver for the second, bronze for the third and stone from the fourth on.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { METALS, TrophyBall, trophyGrid } from '../../src/ui/TrophyBall';
import { frame, type Grid } from '../../src/vendor/crystal-ball/crystal-ball.js';

afterEach(cleanup);

const ENGRAVED = '#8a6a12';

/** The plaque's five rows of digits, '#' engraved. */
function digits(grid: Grid): string[] {
  return grid.slice(17, 22).map((row) => row.map((c) => (c === ENGRAVED ? '#' : '.')).join(''));
}

describe('trophyGrid', () => {
  it('engraves the score under the ball, on a plaque as wide as the ball', () => {
    const grid = trophyGrid('summer', 150, 1);
    expect(grid).toHaveLength(24);
    expect(grid.every((row) => row.length === 16)).toBe(true);
    expect(grid.slice(0, 16)).toEqual(frame('summer', 0));
    expect(digits(grid)).toEqual([
      '...#..###.###...',
      '..##..#...#.#...',
      '...#..###.#.#...',
      '...#....#.#.#...',
      '..###.###.###...',
    ]);
  });

  it('sets the thousands apart and widens the plaque, the ball centred on it', () => {
    const grid = trophyGrid('autumn', 1250, 1);
    expect(grid.every((row) => row.length === 20)).toBe(true);
    expect(grid.slice(0, 16).map((row) => row.slice(2, 18))).toEqual(frame('autumn', 0));
    expect(digits(grid)[0]).toBe('...#...###.###.###..');
  });

  it('cuts the plaque corners and engraves a zero for no laurels', () => {
    const grid = trophyGrid('winter', 0, 1);
    expect(grid[16]![0]).toBeNull();
    expect(grid[23]![15]).toBeNull();
    expect(digits(grid)[1]).toBe('......#.#.......');
  });

  it('makes the plaque gold for the first, silver, bronze, then stone from the fourth on', () => {
    const plaque = (rank: number) => {
      const grid = trophyGrid('summer', 150, rank);
      return { face: grid[16]![5], engraved: grid[17]![3] };
    };
    const faces = (metal: (typeof METALS)[keyof typeof METALS]) => ({
      face: metal.face,
      engraved: metal.engraved,
    });
    expect(plaque(1)).toEqual(faces(METALS.gold));
    expect(plaque(2)).toEqual(faces(METALS.silver));
    expect(plaque(3)).toEqual(faces(METALS.bronze));
    expect(plaque(4)).toEqual(faces(METALS.stone));
    expect(plaque(12)).toEqual(faces(METALS.stone));
  });
});

describe('TrophyBall', () => {
  it('draws the ball and its plaque three CSS px per pixel at 48, hidden from screen readers', () => {
    const { container } = render(<TrophyBall variant="summer" score={150} rank={4} />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('width')).toBe('48');
    expect(svg.getAttribute('height')).toBe('72');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
  });
});
