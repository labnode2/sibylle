// The canvases of la roue de la fortune: the wheel, which turns to the sector the server drew and
// slows down, its nib knocked aside by each peg; the chest, which shakes until it is clicked, then
// loses its lid and lets its prize rise out in a halo; and la une's small wheel. Without
// animations (« couper les animations », prefers-reduced-motion), the wheel shows where it stops,
// and the chest stands still, then shows itself open at the click.
import { useEffect, useRef, useState } from 'react';

import { motionReduced } from '../../../ui/motion';
import type { WheelPrize } from '../api';
import {
  bounds,
  CHEST_DONE,
  CHEST_H,
  CHEST_W,
  drawChestOpening,
  drawChestWaiting,
  drawThumb,
  drawWheel,
  TAU,
  underNib,
  WHEEL_PX,
  type SectorArt,
} from './pixelArt';
import chestStyles from './chest.module.css';
import styles from './wheel.module.css';

const SPIN_MS = 4200;
const TURNS = 5;
// The nib stays pushed aside for this many frames after a peg.
const KNOCK_FRAMES = 3;

/** The latest version of a callback, for effects that must not start again when it changes. */
function useLatest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

export type Landing = { sector: number; key: number };

export function PixelWheel({
  sectors,
  landing,
  onStopped,
  label,
}: {
  sectors: readonly SectorArt[];
  /** The sector to stop on; a new key starts a new spin. */
  landing: Landing | null;
  onStopped: () => void;
  label: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const rotation = useRef(0);
  const stopped = useLatest(onStopped);
  const layout = useLatest(sectors);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const art = layout.current;
    if (!landing) {
      drawWheel(ctx, art, rotation.current);
      return;
    }
    const starts = bounds(art);
    const start = starts[landing.sector] ?? 0;
    const end = starts[landing.sector + 1] ?? 1;
    // Somewhere inside the sector, never on its edge.
    const share = start + (end - start) * (0.2 + Math.random() * 0.6);
    const from = rotation.current;
    const to = from + TURNS * TAU + ((((-share * TAU - from) % TAU) + TAU) % TAU);
    if (motionReduced()) {
      rotation.current = to % TAU;
      drawWheel(ctx, art, rotation.current);
      stopped.current();
      return;
    }
    let frame = 0;
    let knock = 0;
    let last = underNib(starts, from);
    const started = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - started) / SPIN_MS);
      rotation.current = from + (to - from) * (1 - Math.pow(1 - k, 4));
      const under = underNib(starts, rotation.current);
      if (under !== last) {
        knock = KNOCK_FRAMES;
        last = under;
      }
      drawWheel(ctx, art, rotation.current, knock > 0 && k < 1);
      knock = Math.max(0, knock - 1);
      if (k < 1) {
        frame = requestAnimationFrame(step);
      } else {
        rotation.current %= TAU;
        stopped.current();
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [landing, layout, stopped]);

  return (
    <canvas
      ref={canvas}
      width={WHEEL_PX}
      height={WHEEL_PX}
      className={styles.wheel}
      role="img"
      aria-label={label}
    />
  );
}

export function PixelChest({
  prize,
  onOpened,
  label,
  hint,
}: {
  prize: WheelPrize;
  onOpened: () => void;
  /** What the chest, a button, says to screen readers: « Ouvrir le Coffre ». */
  label: string;
  /** The line under the chest until it is opened. */
  hint: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const opened = useLatest(onOpened);
  // When the click came, on the clock of requestAnimationFrame; null while the chest waits.
  const clicked = useRef<number | null>(null);
  // Starts the drawing loop again: the click's opening, even when the waiting chest stood still.
  const wake = useRef(() => {});
  const [open, setOpen] = useState(false);

  // At hand for the keyboard, and in sight.
  useEffect(() => button.current?.focus(), []);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const still = motionReduced();
    let frame = 0;
    let told = false;
    const shown = performance.now();
    const step = (now: number) => {
      const from = clicked.current;
      if (from === null) {
        drawChestWaiting(ctx, now - shown, still);
        // Without animations, a single still picture until the click.
        if (!still) frame = requestAnimationFrame(step);
        return;
      }
      const t = still ? CHEST_DONE : now - from;
      drawChestOpening(ctx, prize, t);
      if (t >= CHEST_DONE && !told) {
        told = true;
        opened.current();
      }
      // The halo keeps turning, behind the popup and after it, as long as the chest shows.
      if (!still) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    wake.current = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(step);
    };
    return () => cancelAnimationFrame(frame);
  }, [prize, opened]);

  const openChest = () => {
    if (clicked.current !== null) return;
    clicked.current = performance.now();
    setOpen(true);
    wake.current();
  };

  return (
    <div className={chestStyles.chestBox}>
      <button
        ref={button}
        type="button"
        className={chestStyles.chestButton}
        onClick={openChest}
        disabled={open}
        aria-label={label}
      >
        <canvas
          ref={canvas}
          width={CHEST_W}
          height={CHEST_H}
          className={chestStyles.chest}
          aria-hidden="true"
        />
      </button>
      <p className={chestStyles.hint} aria-hidden={open}>
        {open ? '\u00a0' : hint}
      </p>
    </div>
  );
}

/** La une's small wheel, drawn once at half its size: 32 or 48. */
export function WheelThumb({ size }: { size: 32 | 48 }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const px = size / 2;
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (ctx) drawThumb(ctx, px);
  }, [px]);
  return (
    <canvas
      ref={canvas}
      width={px}
      height={px}
      className={styles.thumb}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}
