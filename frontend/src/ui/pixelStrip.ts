// Pixel art as SVG images made once (`data:`): nothing to download, and sharp at every size. A
// drawing is rows of letters, one per pixel ('.' is transparent), each letter a colour. The
// « Tuto » and « Charte » images (features/welcome/art.ts) are such drawings, of any size.

export type Colors = Readonly<Record<string, string>>;

/** A drawing as one path per colour, made of its runs of one colour in each row. */
function paths(frame: readonly string[], colors: Colors): string {
  const found = new Map<string, string>();
  frame.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const color = row[x]!;
      let width = 1;
      while (row[x + width] === color) width += 1;
      if (color !== '.') {
        found.set(color, `${found.get(color) ?? ''}M${x} ${y}h${width}v1h-${width}z`);
      }
      x += width;
    }
  });
  return [...found].map(([color, d]) => `<path fill="${colors[color]}" d="${d}"/>`).join('');
}

/** A still drawing, as large as its rows: the source of its image. */
export function picture(rows: readonly string[], colors: Colors): string {
  const width = rows[0]?.length ?? 0;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${rows.length}" ` +
    `viewBox="0 0 ${width} ${rows.length}" shape-rendering="crispEdges">` +
    `${paths(rows, colors)}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
