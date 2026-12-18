// La roue de la fortune in pixel art: the wheel and its pen nib, the chest and its prizes, drawn on
// small canvases that CSS scales up without smoothing. The wheel's sectors come from the server,
// each as wide as its chance, clockwise from the nib.
import type { WheelPrize, WheelSlice } from '../api';
import { PRIZE_ART, PRIZE_PALETTE, type PrizeArtKey } from './prizeArt';

export type SectorArt = { slice: WheelSlice; weight: number };

export const TAU = Math.PI * 2;

const INK = '#15162d';
const GOLD = '#f2c230';
const GOLD_DARK = '#a8740f';
const BROWN = '#5c3d05';
const LIGHT = '#fff3a8';

/** Each slice's colour. */
export function sliceColor(slice: WheelSlice): string {
  switch (slice) {
    case 'laurel':
      return '#3f9b4f';
    case 'respin':
      return '#3b4bb3';
    case 'wordle_double':
      return '#7a5bc4';
    case 'headline':
      return '#2a6e36';
    case 'coins':
      return '#d98a2b';
    case 'color_coupon':
      return '#c0504d';
    case 'chest':
      return GOLD;
  }
}

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

/** A sprite of characters, one per pixel; `.` is left empty. */
function sprite(
  ctx: CanvasRenderingContext2D,
  rows: readonly string[],
  x: number,
  y: number,
  palette: Record<string, string>,
  scale = 1,
) {
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      const colour = palette[ch];
      if (!colour) return;
      ctx.fillStyle = colour;
      ctx.fillRect(x + i * scale, y + j * scale, scale, scale);
    }),
  );
}

// The wheel: 128 × 128, shown at 256 × 256, its centre a little low so that the nib fits above
// the rim. The rim, outlined, carries a round gold peg at each sector's edge.
export const WHEEL_PX = 128;
const CX = 64;
const CY = 66;
const RIM_OUT = 61;
const DISC = 56;
const HUB = 8;
const PEG_AT = (DISC + RIM_OUT) / 2;
const PEG_R = 2.3;
// The pen nib, 13 × 13, outlined in ink: its collar above the rim, its tip on the disc, its slit
// down the middle, lit from the left.
const NIB = [
  '.###########.',
  '.#LLooooodd#.',
  '.#LLooooodd#.',
  '.###########.',
  '..#Loooodd#..',
  '..#Loo#odd#..',
  '..#Loo#odd#..',
  '...#Lo#od#...',
  '...#Lo#od#...',
  '....#L#d#....',
  '....#L#d#....',
  '.....###.....',
  '......#......',
];

/** Where each sector starts, as a share of the turn, and the total of the weights. */
export function bounds(sectors: readonly SectorArt[]): number[] {
  const total = sectors.reduce((sum, sector) => sum + sector.weight, 0);
  let start = 0;
  return sectors.map((sector) => {
    const at = start / total;
    start += sector.weight;
    return at;
  });
}

/** The sector at a share of the turn (0 at the nib, clockwise). */
export function sectorAt(starts: readonly number[], share: number): number {
  for (let index = starts.length - 1; index >= 0; index--) {
    if (share >= (starts[index] ?? 0)) return index;
  }
  return 0;
}

/** The sector under the nib when the wheel has turned `rotation` radians clockwise. */
export function underNib(starts: readonly number[], rotation: number): number {
  return sectorAt(starts, (((-rotation % TAU) + TAU) % TAU) / TAU);
}

// Each pixel's distance from the centre and angle from the nib, clockwise: worked out once, the
// wheel only turns.
let polar: { r: Float32Array; angle: Float32Array } | null = null;

function polarGrid() {
  if (polar) return polar;
  const r = new Float32Array(WHEEL_PX * WHEEL_PX);
  const angle = new Float32Array(WHEEL_PX * WHEEL_PX);
  for (let y = 0; y < WHEEL_PX; y++) {
    for (let x = 0; x < WHEEL_PX; x++) {
      const dx = x + 0.5 - CX;
      const dy = y + 0.5 - CY;
      r[y * WHEEL_PX + x] = Math.hypot(dx, dy);
      angle[y * WHEEL_PX + x] = (Math.atan2(dx, -dy) + TAU) % TAU;
    }
  }
  polar = { r, angle };
  return polar;
}

/** `colour` darkened toward the ink by `share` (0 to 1). */
function shade(colour: readonly number[], share: number): [number, number, number] {
  const ink = rgb(INK);
  return [0, 1, 2].map((i) => Math.round((colour[i] ?? 0) * (1 - share) + ink[i]! * share)) as [
    number,
    number,
    number,
  ];
}

/** The wheel turned `rotation` radians clockwise; the nib pushed aside while a peg passes. */
export function drawWheel(
  ctx: CanvasRenderingContext2D,
  sectors: readonly SectorArt[],
  rotation: number,
  nibPushed = false,
) {
  const starts = bounds(sectors);
  const colours = sectors.map((sector) => rgb(sliceColor(sector.slice)));
  const edges = colours.map((colour) => shade(colour, 0.3));
  const ink = rgb(INK);
  const gold = rgb(GOLD);
  const goldDark = rgb(GOLD_DARK);
  const brown = rgb(BROWN);
  const light = rgb(LIGHT);
  // The pegs, where each sector starts, turned with the wheel.
  const pegs = starts.map((start) => {
    const angle = start * TAU + rotation;
    return [CX + Math.sin(angle) * PEG_AT, CY - Math.cos(angle) * PEG_AT] as const;
  });
  const grid = polarGrid();
  const image = ctx.createImageData(WHEEL_PX, WHEEL_PX);
  const data = image.data;
  for (let y = 0; y < WHEEL_PX; y++) {
    for (let x = 0; x < WHEEL_PX; x++) {
      const r = grid.r[y * WHEEL_PX + x] ?? RIM_OUT;
      if (r >= RIM_OUT) continue;
      let colour: readonly number[];
      if (r < HUB) {
        // The hub: outlined, a brown axle, a glint at its top left.
        const glint = Math.hypot(x + 0.5 - CX + 3, y + 0.5 - CY + 3) < 1.5;
        colour = r >= HUB - 1.2 || r < 2.5 ? brown : glint ? light : gold;
      } else if (r >= DISC) {
        // The rim: outlined inside and out, and its pegs, lit at their top left.
        let peg: readonly [number, number] | undefined;
        for (const centre of pegs) {
          if (Math.hypot(x + 0.5 - centre[0], y + 0.5 - centre[1]) < PEG_R) peg = centre;
        }
        if (peg) {
          const lit = Math.hypot(x + 0.5 - (peg[0] - 0.8), y + 0.5 - (peg[1] - 0.8)) < 0.9;
          colour = lit ? light : gold;
        } else if (r >= RIM_OUT - 1.2 || r < DISC + 1) colour = brown;
        else colour = goldDark;
      } else {
        const angle = ((((grid.angle[y * WHEEL_PX + x] ?? 0) - rotation) % TAU) + TAU) % TAU;
        const share = angle / TAU;
        const index = sectorAt(starts, share);
        const start = starts[index] ?? 0;
        if ((share - start) * TAU * r < 1.2) colour = ink;
        // A shadow under the rim.
        else if (r >= DISC - 2) colour = edges[index] ?? ink;
        else colour = colours[index] ?? ink;
      }
      const at = (y * WHEEL_PX + x) * 4;
      data[at] = colour[0] ?? 0;
      data[at + 1] = colour[1] ?? 0;
      data[at + 2] = colour[2] ?? 0;
      data[at + 3] = 255;
    }
  }
  ctx.clearRect(0, 0, WHEEL_PX, WHEEL_PX);
  ctx.putImageData(image, 0, 0);
  sprite(ctx, NIB, CX - 6 + (nibPushed ? 2 : 0), 0, {
    '#': INK,
    o: GOLD,
    d: GOLD_DARK,
    L: LIGHT,
  });
}

// La une's small wheel: the real one in small and at rest, its sectors as the server lays them out
// (domain/wheel.py), the Brève's green on the right; of the lines between them only the long
// one through the hub, from the nib down; its gold rim and hub, and the nib on top.
const THUMB_SECTORS: readonly SectorArt[] = [
  { slice: 'laurel', weight: 500 },
  { slice: 'respin', weight: 200 },
  { slice: 'wordle_double', weight: 100 },
  { slice: 'headline', weight: 68 },
  { slice: 'coins', weight: 60 },
  { slice: 'color_coupon', weight: 40 },
  { slice: 'chest', weight: 32 },
];

/** La une's small wheel, `px` × `px` (16 or 24: half the size it shows at). */
export function drawThumb(ctx: CanvasRenderingContext2D, px: number) {
  const starts = bounds(THUMB_SECTORS);
  const cx = px / 2;
  const cy = px * 0.533;
  const rim = px * 0.467;
  const disc = rim - px * 0.075;
  const hub = px * 0.13;
  ctx.clearRect(0, 0, px, px);
  for (let y = 0; y < px; y++) {
    for (let x = 0; x < px; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const r = Math.hypot(dx, dy);
      if (r >= rim) continue;
      if (r < hub) ctx.fillStyle = r >= hub - 0.8 ? BROWN : GOLD;
      else if (r >= disc) ctx.fillStyle = r >= rim - 0.8 || r < disc + 0.6 ? BROWN : GOLD_DARK;
      else {
        const share = ((Math.atan2(dx, -dy) + TAU) % TAU) / TAU;
        const index = sectorAt(starts, share);
        const sector = THUMB_SECTORS[index];
        // The Brève starts at the nib, the Deuxième édition right below the hub.
        const onLine = index < 2 && (share - (starts[index] ?? 0)) * TAU * r < 1;
        ctx.fillStyle = onLine || !sector ? INK : sliceColor(sector.slice);
      }
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const nib = px >= 24 ? ['####', '#oo#', '.##.'] : ['####', '.##.'];
  sprite(ctx, nib, px / 2 - 2, 0, { '#': INK, o: GOLD });
}

/** A prize's pixel art is PRIZE_PX × PRIZE_PX. */
export const PRIZE_PX = 32;

/** A prize's pixel art, its top left corner at (x, y). */
export function drawPrize(ctx: CanvasRenderingContext2D, key: PrizeArtKey, x = 0, y = 0) {
  sprite(ctx, PRIZE_ART[key], x, y, PRIZE_PALETTE);
}

// The chest: 96 × 88, shown at 192 × 176 like the wheel, at the bottom, with room above it for
// the 32 × 32 prize that rises out. Its front is 48 wide; its lid shuts on the front's top edge.
export const CHEST_W = 96;
export const CHEST_H = 88;
const CHEST_X = 24;
const FRONT_Y = 56;
const FRONT_H = 28;
const WOOD_LINE = '#8a5f0c';

function rect(
  ctx: CanvasRenderingContext2D,
  colour: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w, h);
}

/** A gold band, `x` its left edge, lit on its left and riveted at both ends. */
function band(ctx: CanvasRenderingContext2D, x: number, y: number, h: number) {
  rect(ctx, GOLD, x, y, 4, h);
  rect(ctx, LIGHT, x, y, 1, h);
  rect(ctx, BROWN, x + 1, y + 2, 2, 2);
  rect(ctx, BROWN, x + 1, y + h - 4, 2, 2);
}

/** The chest's front: planks between two gold bands, its lock in the middle. */
function chestBody(ctx: CanvasRenderingContext2D, shift: number) {
  const x = CHEST_X + shift;
  const y = FRONT_Y;
  rect(ctx, BROWN, x, y, 48, FRONT_H);
  rect(ctx, GOLD_DARK, x + 2, y + 2, 44, FRONT_H - 4);
  // The planks, and the shadow at the bottom.
  rect(ctx, WOOD_LINE, x + 2, y + 10, 44, 1);
  rect(ctx, WOOD_LINE, x + 2, y + 18, 44, 1);
  rect(ctx, WOOD_LINE, x + 2, y + FRONT_H - 4, 44, 2);
  band(ctx, x + 8, y + 2, FRONT_H - 4);
  band(ctx, x + 36, y + 2, FRONT_H - 4);
  // The lock: a gold plate, its keyhole.
  rect(ctx, BROWN, x + 19, y, 10, 13);
  rect(ctx, GOLD, x + 20, y + 1, 8, 11);
  rect(ctx, LIGHT, x + 20, y + 1, 8, 1);
  rect(ctx, BROWN, x + 23, y + 4, 2, 2);
  rect(ctx, BROWN, x + 23, y + 6, 2, 3);
  rect(ctx, BROWN, x + 22, y + 6, 4, 1);
}

/** The lid, shut, raised `lift` pixels: rounded on top, lit along its curve, its two bands. */
function closedLid(ctx: CanvasRenderingContext2D, shift: number, lift: number) {
  const x = CHEST_X + shift;
  const y = FRONT_Y - 14 - lift;
  rect(ctx, BROWN, x + 6, y, 36, 2);
  rect(ctx, BROWN, x + 2, y + 2, 44, 2);
  rect(ctx, BROWN, x, y + 4, 48, 12);
  rect(ctx, GOLD_DARK, x + 6, y + 2, 36, 2);
  rect(ctx, GOLD_DARK, x + 2, y + 4, 44, 8);
  rect(ctx, LIGHT, x + 6, y + 2, 36, 1);
  rect(ctx, WOOD_LINE, x + 2, y + 8, 44, 1);
  band(ctx, x + 8, y + 2, 12);
  band(ctx, x + 36, y + 2, 12);
}

/** The chest without its lid: above its front, its back edge, and the inside lit by what it holds,
 *  brighter toward the front. */
function openBox(ctx: CanvasRenderingContext2D) {
  rect(ctx, BROWN, CHEST_X, FRONT_Y - 10, 48, 10);
  const glow = ['#7a520c', GOLD, LIGHT, '#ffffff'];
  glow.forEach((colour, row) => rect(ctx, colour, CHEST_X + 2, FRONT_Y - 8 + row * 2, 44, 2));
}

// The halo behind a prize out of the chest: twelve thin rays turning around a pale heart.
const HALO_R = 26;
const RAY = '#ffd84d';

function halo(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, turn: number) {
  const r = Math.ceil(radius);
  for (let y = cy - r; y < cy + r; y++) {
    for (let x = cx - r; x < cx + r; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d = Math.hypot(dx, dy);
      if (d >= radius) continue;
      if (d < radius / 2) ctx.fillStyle = LIGHT;
      else if (Math.floor(((Math.atan2(dy, dx) / TAU + turn + 1) % 1) * 24) % 2) continue;
      else ctx.fillStyle = RAY;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

/** A small star of light, two pixels to its every one: its centre white, its four arms pale gold
 *  (or `arms`). */
function glint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  big: boolean,
  arms: string = LIGHT,
) {
  rect(ctx, arms, x - 2, y, 6, 2);
  rect(ctx, arms, x, y - 2, 2, 6);
  if (big) {
    rect(ctx, arms, x - 4, y, 2, 2);
    rect(ctx, arms, x + 4, y, 2, 2);
    rect(ctx, arms, x, y - 4, 2, 2);
    rect(ctx, arms, x, y + 4, 2, 2);
  }
  rect(ctx, '#ffffff', x, y, 2, 2);
}

/** The closed chest alone, still, CHEST_ICON_W × CHEST_ICON_H: the picture of the chest's card. */
export const CHEST_ICON_W = 48;
export const CHEST_ICON_H = 42;

export function drawChestIcon(ctx: CanvasRenderingContext2D) {
  ctx.clearRect(0, 0, CHEST_ICON_W, CHEST_ICON_H);
  ctx.save();
  ctx.translate(-CHEST_X, -(FRONT_Y - 14));
  chestBody(ctx, 0);
  closedLid(ctx, 0, 0);
  ctx.restore();
}

// The waiting chest shakes in bursts: it shakes for SHAKE_MS of every SHAKE_EVERY.
const SHAKE_EVERY = 1100;
const SHAKE_MS = 480;

/** The closed chest waiting for a click, `t` ms after it showed: shaken in bursts, hopping at the
 *  peak of each, a glint on its lock between them. Still when `still`. */
export function drawChestWaiting(ctx: CanvasRenderingContext2D, t: number, still = false) {
  ctx.clearRect(0, 0, CHEST_W, CHEST_H);
  const phase = t % SHAKE_EVERY;
  const shaking = !still && phase < SHAKE_MS;
  const shift = shaking ? (Math.floor(phase / 60) % 2 ? 2 : -2) : 0;
  const hop = shaking && phase > SHAKE_MS / 3 && phase < (2 * SHAKE_MS) / 3 ? 2 : 0;
  ctx.save();
  ctx.translate(0, -hop);
  chestBody(ctx, shift);
  closedLid(ctx, shift, shaking ? (Math.floor(phase / 120) % 2) * 2 : 0);
  ctx.restore();
  if (!shaking && !still && phase > SHAKE_MS + 200 && phase < SHAKE_MS + 420) {
    glint(ctx, CHEST_X + 26, FRONT_Y + 2, phase > SHAKE_MS + 280 && phase < SHAKE_MS + 340);
  }
}

// The opening, from the click: the lid rattles and rises, light leaking under it, then the lid is
// gone and the prize rises out of the open chest, a little higher than where it settles, in a halo
// that grows with it and then keeps turning, a few glints twinkling around.
const BURST_MS = 260;
const RISE_MS = 650;

/** The chest `t` ms after the click that opens it. */
export function drawChestOpening(ctx: CanvasRenderingContext2D, prize: WheelPrize, t: number) {
  ctx.clearRect(0, 0, CHEST_W, CHEST_H);
  if (t < BURST_MS) {
    const shift = Math.floor(t / 45) % 2 ? 2 : -2;
    rect(ctx, LIGHT, CHEST_X + 2 + shift, FRONT_Y - 8, 44, 8);
    chestBody(ctx, shift);
    closedLid(ctx, shift, 2 + Math.floor((t / BURST_MS) * 3) * 2);
    return;
  }
  const after = t - BURST_MS;
  // From inside the chest to a little above its place, then back to it (an ease out with a
  // bounce); the halo grows faster than the prize rises.
  const k = Math.min(1, after / RISE_MS);
  const back = 1.6;
  const ease = 1 + (back + 1) * Math.pow(k - 1, 3) + back * Math.pow(k - 1, 2);
  const from = FRONT_Y;
  const to = 12;
  const top = Math.round(from - ease * (from - to));
  const grow = 1 - Math.pow(1 - Math.min(1, after / 400), 2);
  // Behind the prize, kept whole on the canvas when the prize springs above its place.
  const cy = Math.max(top + PRIZE_PX / 2, HALO_R);
  halo(ctx, CHEST_W / 2, cy, 8 + grow * (HALO_R - 8), after / 9000);
  openBox(ctx);
  // Out of the chest only: under its front edge, the prize is still inside.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, CHEST_W, FRONT_Y);
  ctx.clip();
  drawPrize(ctx, prize, (CHEST_W - PRIZE_PX) / 2, top);
  ctx.restore();
  chestBody(ctx, 0);
  // Glints around the halo once the prize is out, each in its own beat.
  if (k < 1) return;
  const glints: [number, number][] = [
    [12, 18],
    [84, 12],
    [16, 44],
    [80, 40],
  ];
  glints.forEach(([x, y], index) => {
    const beat = (after / 170 + index * 2.1) % 5;
    if (beat < 2) glint(ctx, x, y, beat > 0.6 && beat < 1.4, GOLD);
  });
}

/** When the prize has risen out, from the click. */
export const CHEST_DONE = BURST_MS + RISE_MS;
