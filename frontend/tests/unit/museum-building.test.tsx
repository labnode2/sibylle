// The museum's way in (card #110): a 32 × 32 colour pixel art drawn in an SVG of rectangles, every
// row as wide as the others and in known colours, hidden from screen readers.
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  BUILDING,
  COLORS,
  MuseumBuilding,
} from '../../src/features/games/pixel-mystere/MuseumBuilding';

describe('MuseumBuilding', () => {
  it('draws the museum in an SVG that screen readers skip', () => {
    const { container } = render(<MuseumBuilding />);
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('viewBox', `0 0 ${BUILDING[0].length} ${BUILDING.length}`);
    expect(svg).toHaveAttribute('shape-rendering', 'crispEdges');
    // One screen pixel per pixel by default: 32 × 32 on screen.
    expect(svg).toHaveAttribute('width', '32');
    expect(svg).toHaveAttribute('height', '32');
    expect(svg?.querySelectorAll('rect').length).toBeGreaterThan(0);
  });

  it('is a 32 × 32 grid, every row as wide as the others, in known colours', () => {
    expect(BUILDING).toHaveLength(32);
    const row = new RegExp(`^[.${Object.keys(COLORS).join('')}]+$`);
    for (const line of BUILDING) {
      expect(line).toHaveLength(32);
      expect(line).toMatch(row);
    }
  });
});
