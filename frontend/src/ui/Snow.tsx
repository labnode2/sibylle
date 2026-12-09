// The Christmas snow (card #105): from 1 December to 31 January, pixel flakes fall over the
// pages (ui/snowfall.ts), under the menus, the dialogs and the notes. It says nothing to screen
// readers and lets every click through. It stops without animations (« couper les animations »,
// prefers-reduced-motion), on this device's « Neige de Noël » turned off, and on the pages that
// keep it away (ui/snow.ts). The canvas only moves while the page is seen: the browser holds
// requestAnimationFrame back in a hidden tab.
import { useEffect, useRef } from 'react';

import { useMotionReduced } from './motion';
import { useSnowKeptAway, useSnowSeason, useSnowWanted } from './snow';
import { fall, fit, PIXELS, SCALE, spot, STEP_MS, type Flake, type Ink } from './snowfall';
import styles from './snow.module.css';

export function Snow() {
  const season = useSnowSeason();
  const wanted = useSnowWanted();
  const still = useMotionReduced();
  const away = useSnowKeptAway();
  if (!season || !wanted || still || away) return null;
  return <Snowfall />;
}

const INKS: [Ink, string][] = [
  ['e', '--snow-edge'],
  ['h', '--snow-heart'],
];

function Snowfall() {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const layer = box.current;
    const surface = canvas.current;
    const context = surface?.getContext('2d');
    if (!layer || !surface || !context) return;
    let flakes: Flake[] = [];
    let width = 0;
    let height = 0;

    const draw = () => {
      context.clearRect(0, 0, width, height);
      // The theme's inks, read again each time: the theme may change while it snows.
      const style = getComputedStyle(layer);
      for (const [ink, color] of INKS) {
        context.fillStyle = style.getPropertyValue(color);
        for (const flake of flakes) {
          const [x, y] = spot(flake);
          for (const [dx, dy] of PIXELS[flake.kind][ink]) context.fillRect(x + dx, y + dy, 1, 1);
        }
      }
    };

    // One canvas pixel for 3 × 3 px of the screen, the canvas a little wider than the screen
    // rather than narrower; its box cuts what goes past.
    const size = () => {
      width = Math.ceil(layer.clientWidth / SCALE);
      height = Math.ceil(layer.clientHeight / SCALE);
      surface.width = width;
      surface.height = height;
      surface.style.width = `${width * SCALE}px`;
      surface.style.height = `${height * SCALE}px`;
      flakes = fit(flakes, width, height, Math.random);
      draw();
    };
    size();
    window.addEventListener('resize', size);

    // A frame is asked for only when a step is due, half a frame early on average, rather than
    // 60 or 120 times a second for a step on every fourth or eighth.
    let timer = 0;
    let frame = 0;
    const next = () => {
      timer = window.setTimeout(() => {
        frame = requestAnimationFrame(step);
      }, STEP_MS - 8);
    };
    const step = () => {
      fall(flakes, width, height, Math.random);
      draw();
      next();
    };
    next();
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', size);
    };
  }, []);

  return (
    <div ref={box} className={styles.snow} aria-hidden="true">
      <canvas ref={canvas} className={styles.canvas} />
    </div>
  );
}
