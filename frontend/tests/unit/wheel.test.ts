// La roue de la fortune's geometry: each sector as wide as its weight, and the wheel turned so
// that the nib points at the sector the server drew.
import { describe, expect, it } from 'vitest';

import {
  bounds,
  sectorAt,
  TAU,
  underNib,
  type SectorArt,
} from '../../src/features/games/wheel/pixelArt';

const SECTORS: SectorArt[] = [
  { slice: 'laurel', weight: 500 },
  { slice: 'respin', weight: 200 },
  { slice: 'coins', weight: 268 },
  { slice: 'chest', weight: 32 },
];

describe('wheel geometry', () => {
  it('starts each sector where the previous one ends', () => {
    expect(bounds(SECTORS)).toEqual([0, 0.5, 0.7, 0.968]);
    expect(sectorAt(bounds(SECTORS), 0.99)).toBe(3);
  });

  it('brings the drawn sector under the nib', () => {
    const starts = bounds(SECTORS);
    for (const [index, start] of starts.entries()) {
      const end = starts[index + 1] ?? 1;
      const share = (start + end) / 2;
      // The turn the wheel makes to stop there, as WheelArt works it out.
      const rotation = 5 * TAU + ((((-share * TAU) % TAU) + TAU) % TAU);
      expect(underNib(starts, rotation)).toBe(index);
    }
  });
});
