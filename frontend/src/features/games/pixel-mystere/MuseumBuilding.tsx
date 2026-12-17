// Pixel mystère's museum as its way in shows it (card #110): the front of a classical temple in
// colour, 24 × 24 pixels drawn two screen pixels each. An ochre pediment outlined in dark with a
// light rose window, the cream band of its sign, four cream columns, mauve walls with two
// arched windows on either side of an ochre double door, a low ochre wing on each side and two
// grey steps. No background: the wall paint of its frame shows through.

export const COLORS = {
  K: '#3a2a3a', // outline
  O: '#e3a33c', // ochre
  S: '#b8692a', // ochre's shade
  C: '#f3ead2', // cream stone
  M: '#9b6b8f', // mauve walls
  V: '#4b2b4f', // windows, the door's lintel
  G: '#cfd8cf', // the steps
  H: '#9aa89c', // the steps' fronts
} as const;
type Color = keyof typeof COLORS;

/** The drawing, one letter per pixel ('.' is transparent). */
export const BUILDING = [
  '...........KK...........',
  '.........KKOOKK.........',
  '.......KKOOCCOOKK.......',
  '.....KKOOOCSSCOOOKK.....',
  '...KKOOOOOCSSCOOOOOKK...',
  '.KKSSSSSSSSCCSSSSSSSSKK.',
  '.KKKKKKKKKKKKKKKKKKKKKK.',
  '..KCCCCCCCCCCCCCCCCCCK..',
  '..KCKKCKCKKCCKKCKCKKCK..',
  '..KCCCCCCCCCCCCCCCCCCK..',
  '..KKKKKKKKKKKKKKKKKKKK..',
  '..CCCMMMCCCMMCCCMMMCCC..',
  '..KCMMMMMCMMMMCMMMMMCK..',
  'KKKCMMVMMCVVVVCMMVMMCKKK',
  'KOOCMVVVMCOSSOCMVVVMCOOK',
  'KVOCMVVVMCOSSOCMVVVMCOVK',
  'KVOCMVVVMCOSSOCMVVVMCOVK',
  'KVOCMVVVMCOSSOCMVVVMCOVK',
  'KOOCMMMMMCOSSOCMMMMMCOOK',
  'KOCCCMMMCCCSSCCCMMMCCCOK',
  'KOOGGGGGGGGGGGGGGGGGGOOK',
  'KOOHHHHHHHHHHHHHHHHHHOOK',
  'GGGGGGGGGGGGGGGGGGGGGGGG',
  'HHHHHHHHHHHHHHHHHHHHHHHH',
] as const;

const WIDTH = BUILDING[0].length;
const HEIGHT = BUILDING.length;

type Run = { x: number; y: number; width: number; color: Color };

/** Each row as runs of one colour, to keep the drawing small. */
function runs(rows: readonly string[]): Run[] {
  const found: Run[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const color = row[x] as Color | '.';
      let width = 1;
      while (row[x + width] === color) width += 1;
      if (color !== '.') found.push({ x, y, width, color });
      x += width;
    }
  });
  return found;
}

const DRAWN = runs(BUILDING);

/** The museum, `size` pixels wide: a multiple of 24 keeps it sharp. It says nothing to screen
 *  readers, the museum's name beside it does. */
export function MuseumBuilding({ size = 2 * WIDTH }: { size?: number }) {
  return (
    <svg
      width={size}
      height={(size * HEIGHT) / WIDTH}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {DRAWN.map((run) => (
        <rect
          key={`${run.x}-${run.y}`}
          x={run.x}
          y={run.y}
          width={run.width}
          height={1}
          fill={COLORS[run.color]}
        />
      ))}
    </svg>
  );
}
