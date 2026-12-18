// A prize of la roue de la fortune in 32 × 32 pixel art (prizeArt.ts), scaled up without smoothing,
// best at a whole multiple of 32: in the popup of a spin, and in the list of chances.
import { useEffect, useRef } from 'react';

import { CHEST_ICON_H, CHEST_ICON_W, drawChestIcon, drawPrize, PRIZE_PX } from './pixelArt';
import type { PrizeArtKey } from './prizeArt';
import styles from './prizeArt.module.css';

export function PrizeArt({ art, size }: { art: PrizeArtKey; size: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, PRIZE_PX, PRIZE_PX);
    drawPrize(ctx, art);
  }, [art]);
  // The words beside it say what it is.
  return (
    <canvas
      ref={canvas}
      width={PRIZE_PX}
      height={PRIZE_PX}
      className={styles.art}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

/** The closed chest, `width` wide (best at a whole multiple of 48). */
export function ChestArt({ width }: { width: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (ctx) drawChestIcon(ctx);
  }, []);
  return (
    <canvas
      ref={canvas}
      width={CHEST_ICON_W}
      height={CHEST_ICON_H}
      className={styles.art}
      style={{ width, height: (width * CHEST_ICON_H) / CHEST_ICON_W }}
      aria-hidden="true"
    />
  );
}
