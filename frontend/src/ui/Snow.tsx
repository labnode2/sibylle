// The Christmas snow (card #105): from 1 December to 31 January, pixel flakes fall behind every
// page (ui/snowfall.ts), games and editors included. They lie on the page's paper: the cards, the
// text, the bars, the menus and the dialogs are all drawn over them, and they go up with the page
// as it scrolls. The snow says nothing to screen readers and lets every click through. It stops
// without animations (« couper les animations », prefers-reduced-motion) and on this device's
// « Neige de Noël » turned off (ui/snow.ts). The canvas only moves while the page is seen: the
// browser holds requestAnimationFrame back in a hidden tab.
import { useEffect, useRef } from 'react';

import { useMotionReduced } from './motion';
import { useSnowSeason, useSnowWanted } from './snow';
import {
  band,
  fall,
  fit,
  PIXELS,
  SCALE,
  spot,
  STEP_MS,
  type Band,
  type Flake,
  type Ink,
} from './snowfall';
import styles from './snow.module.css';

export function Snow() {
  const season = useSnowSeason();
  const wanted = useSnowWanted();
  const still = useMotionReduced();
  if (!season || !wanted || still) return null;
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
    // The page and the screen's height, in pixels of the canvas (3 × 3 px of the screen), and
    // the page's rows the canvas holds.
    let width = 0;
    let height = 0;
    let screen = 0;
    let held: Band | undefined;

    const draw = () => {
      if (!held) return;
      const { top, height: rows } = held;
      context.clearRect(0, 0, width, rows);
      // The theme's inks, read again each time: the theme may change while it snows.
      const style = getComputedStyle(layer);
      for (const [ink, color] of INKS) {
        context.fillStyle = style.getPropertyValue(color);
        for (const flake of flakes) {
          const [x, y] = spot(flake);
          if (y < top - 3 || y > top + rows + 3) continue;
          for (const [dx, dy] of PIXELS[flake.kind][ink]) {
            context.fillRect(x + dx, y - top + dy, 1, 1);
          }
        }
      }
    };

    // The canvas over the rows around the screen, once the screen nears its edge; whether it
    // moved. The layer lies on the whole page: how far its top is above the screen's says which
    // of the page's rows the screen shows.
    const follow = () => {
      const view = Math.floor(-layer.getBoundingClientRect().top / SCALE);
      const next = band(view, screen, held);
      if (next === held) return false;
      if (surface.height !== next.height) {
        surface.height = next.height;
        surface.style.height = `${next.height * SCALE}px`;
      }
      surface.style.top = `${next.top * SCALE}px`;
      held = next;
      return true;
    };

    // The page grows with what it shows, and changes with the screen: as many flakes as it
    // wants, the new ones where it grew. The canvas is a little wider than the page rather than
    // narrower; the layer cuts what goes past.
    const size = () => {
      const was = height;
      width = Math.ceil(layer.clientWidth / SCALE);
      height = Math.ceil(layer.clientHeight / SCALE);
      screen = Math.ceil(window.innerHeight / SCALE);
      flakes = fit(flakes, width, height, screen, Math.random, was);
      if (surface.width !== width) {
        surface.width = width;
        surface.style.width = `${width * SCALE}px`;
      }
      held = undefined;
      follow();
      draw();
    };
    size();
    window.addEventListener('resize', size);
    const page = new ResizeObserver(() => size());
    page.observe(layer);

    // The canvas goes up with the page by itself; past half a screen, it is moved and drawn
    // again around the screen, once per frame at most.
    let scrolled = 0;
    const scroll = () => {
      if (scrolled) return;
      scrolled = requestAnimationFrame(() => {
        scrolled = 0;
        if (follow()) draw();
      });
    };
    window.addEventListener('scroll', scroll, { passive: true });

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
      follow();
      draw();
      next();
    };
    next();
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(scrolled);
      page.disconnect();
      window.removeEventListener('resize', size);
      window.removeEventListener('scroll', scroll);
    };
  }, []);

  return (
    <div ref={box} className={styles.snow} aria-hidden="true">
      <canvas ref={canvas} className={styles.canvas} />
    </div>
  );
}
