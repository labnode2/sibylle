// A season's ball as it is engraved (the press card, the collection, the card editor): the kit's
// ball, still on its first frame, standing on a plaque where the gold laurels of the season's end
// are written in pixel digits, at the ball's own pixel size. The plaque is gold for the first,
// silver for the second, bronze for the third and stone from the fourth on.
import { useMemo, type ReactElement } from 'react';

import { frame, type Grid, type Variant } from '../vendor/crystal-ball/crystal-ball.js';
import { PIXEL_DIGITS } from './pixelDigits';

/** A plaque's colors: its face, its sides and the engraving (its bottom edge too). */
type Metal = { face: string; side: string; engraved: string };

/** Gold is the kit's own (crystal-ball-kit); silver is cool, stone warm and dull. */
export const METALS = {
  gold: { face: '#f2c230', side: '#c99a18', engraved: '#8a6a12' },
  silver: { face: '#dfe3ee', side: '#a7acc2', engraved: '#5c6178' },
  bronze: { face: '#d08a4c', side: '#a5622e', engraved: '#6b3a17' },
  stone: { face: '#a8a49c', side: '#85817a', engraved: '#4e4b46' },
} satisfies Record<string, Metal>;

/** The plaque of a rank: ties share it, as they share the rank. */
export function metalOf(rank: number): Metal {
  return rank === 1
    ? METALS.gold
    : rank === 2
      ? METALS.silver
      : rank === 3
        ? METALS.bronze
        : METALS.stone;
}

/** Pixels of the ball's grid, and the plaque's rows under it: its face, the five rows of the
 *  digits, its face, then its bottom edge. */
const BALL = 16;
const PLAQUE = 8;

/** The lit pixels of a score, row by row: digits a pixel apart, the groups of thousands two
 *  apart, as in « 1 250 ». */
function engraving(score: number): boolean[][] {
  const text = String(Math.max(0, Math.round(score)));
  const rows: boolean[][] = [[], [], [], [], []];
  [...text].forEach((digit, n) => {
    if (n > 0) {
      const gap = (text.length - n) % 3 === 0 ? 2 : 1;
      rows.forEach((row) => row.push(...Array<boolean>(gap).fill(false)));
    }
    PIXEL_DIGITS[digit]!.forEach((line, y) => rows[y]!.push(...[...line].map((c) => c === '#')));
  });
  return rows;
}

/** The engraved ball, pixel by pixel: the ball centred on a plaque at least as wide as itself
 *  and two pixels wider than the digits on each side, of an even width so that the ball, the
 *  plaque and the digits share their middle; the plaque's corners are cut. */
export function trophyGrid(variant: Variant, score: number, rank: number): Grid {
  const { face, side: edge, engraved } = metalOf(rank);
  const text = engraving(score);
  const textWidth = text[0]!.length;
  const width = Math.max(BALL, textWidth + 4 + (textWidth % 2));
  const grid: Grid = Array.from({ length: BALL + PLAQUE }, () =>
    Array<string | null>(width).fill(null),
  );
  const ballLeft = (width - BALL) / 2;
  frame(variant, 0).forEach((row, y) =>
    row.forEach((color, x) => {
      grid[y]![ballLeft + x] = color;
    }),
  );
  for (let y = 0; y < PLAQUE; y++) {
    const bottom = y === PLAQUE - 1;
    for (let x = 0; x < width; x++) {
      const side = x === 0 || x === width - 1;
      if (side && (y === 0 || bottom)) continue;
      grid[BALL + y]![x] = bottom ? engraved : side ? edge : face;
    }
  }
  const textLeft = (width - textWidth - (textWidth % 2)) / 2;
  text.forEach((row, y) =>
    row.forEach((lit, x) => {
      if (lit) grid[BALL + 1 + y]![textLeft + x] = engraved;
    }),
  );
  return grid;
}

type Props = {
  variant: Variant;
  /** The gold laurels engraved. */
  score: number;
  /** The rank at the season's end, which makes the plaque gold, silver, bronze or stone. */
  rank: number;
  /** CSS size of the ball in px, a multiple of 16; the plaque adds its rows below. */
  size?: number;
};

/** Decorative: the trophy's name, score and rank are said by the element around it. */
export function TrophyBall({ variant, score, rank, size = 48 }: Props) {
  const grid = useMemo(() => trophyGrid(variant, score, rank), [variant, score, rank]);
  const scale = size / BALL;
  const width = grid[0]!.length;
  const rects: ReactElement[] = [];
  grid.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const color = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === color) end++;
      if (color) {
        rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={end - x} height={1} fill={color} />);
      }
      x = end;
    }
  });
  return (
    <svg
      viewBox={`0 0 ${width} ${grid.length}`}
      width={width * scale}
      height={grid.length * scale}
      shapeRendering="crispEdges"
      aria-hidden="true"
      style={{ display: 'block' }}
    >
      {rects}
    </svg>
  );
}
