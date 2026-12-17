// The New Year's fireworks: from 1 to 15 January, every year, a mini rocket goes up from wherever
// one clicks and bursts above it, and a press held down sends one every 0.1 to 0.5 s, smaller and
// larger, leaning to the sides, over the page (ClickFireworks); on la une, rockets go up and burst
// behind the newspaper's title, between the date bar and the double rule (MastheadFireworks). Once
// in a hundred, a click's rocket goes higher than the others and writes the year that begins, in
// sparkling lights. The sparks (ui/fireworks.ts) say nothing to screen readers and let every click
// through. A press made to draw or to play (the pixel editor's grid, the runner's track, marked
// `data-fireworks="off"`) launches nothing, nor a click made with the keyboard. They stop without
// animations (« couper les animations », prefers-reduced-motion) and on this device's « Feux
// d'artifice du Nouvel An » turned off (ui/newYear.ts). The canvases only move while there is
// something to show: the clicks' once its sparks are out, the title's while it is off the screen,
// and both while the tab is hidden, where the browser holds requestAnimationFrame back.
import { useEffect, useRef } from 'react';

import {
  advance,
  clickBloom,
  clickRocket,
  COLORS,
  newYearOf,
  pixelsOf,
  randomBloom,
  rocket,
  SCALE,
  STEP_MS,
  tones,
  type Spark,
} from './fireworks';
import styles from './fireworks.module.css';
import { useFireworks, YEAR_CHANCE } from './newYear';

export function ClickFireworks() {
  return useFireworks() ? <ClickLayer /> : null;
}

export function MastheadFireworks() {
  return useFireworks() ? <Sky /> : null;
}

/** The theme's inks, each color's four tones (`tones`), read again on each step since the theme
 *  may change meanwhile, and worked out again only then. */
function inksOf(element: Element): () => string[][] {
  let read = '';
  let inks: string[][] = [];
  return () => {
    const style = getComputedStyle(element);
    const paper = style.getPropertyValue('--paper');
    const colors = Array.from({ length: COLORS }, (_, n) =>
      style.getPropertyValue(`--firework-${n + 1}`),
    );
    const now = [paper, ...colors].join();
    if (now !== read) {
      read = now;
      inks = colors.map((color) => tones(color, paper));
    }
    return inks;
  };
}

/** The sparks on the canvas, from the palest tone to the brightest, so that a spark's tip is drawn
 *  over the streaks it crosses. */
function paint(context: CanvasRenderingContext2D, sparks: Spark[], inks: string[][]) {
  const layers = [new Map(), new Map(), new Map(), new Map()] as Map<string, number[]>[];
  for (const spark of sparks) {
    const color = inks[spark.color - 1];
    if (!color) continue;
    for (const [x, y, tone] of pixelsOf(spark)) {
      const layer = layers[tone]!;
      const ink = color[tone]!;
      let pixels = layer.get(ink);
      if (!pixels) layer.set(ink, (pixels = []));
      pixels.push(x, y);
    }
  }
  for (let tone = 3; tone >= 0; tone -= 1) {
    for (const [ink, pixels] of layers[tone]!) {
      context.fillStyle = ink;
      for (let n = 0; n < pixels.length; n += 2) context.fillRect(pixels[n]!, pixels[n + 1]!, 1, 1);
    }
  }
}

/** `step` 30 times a second while it says to go on. A frame is asked for only when a step is
 *  due, half a frame early on average, as for the snow. */
function ticker(step: () => boolean) {
  let timer = 0;
  let frame = 0;
  let running = false;
  const schedule = () => {
    timer = window.setTimeout(() => {
      frame = requestAnimationFrame(run);
    }, STEP_MS - 8);
  };
  const run = () => {
    if (step()) schedule();
    else running = false;
  };
  return {
    start() {
      if (running) return;
      running = true;
      schedule();
    },
    stop() {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      running = false;
    },
  };
}

/** Never more sparks on the screen than this, however fast one clicks: the oldest go first. */
const MOST_SPARKS = 1200;
/** A press held this long, in ms, sends a rocket every 100 to 500 ms, from where it is. */
const HOLD_MS = 350;
const EVERY_MS: [number, number] = [100, 500];

/** Now and then, a click's burst writes the year that begins (`YEAR_CHANCE`). */
const yearNow = () => ({ text: String(newYearOf(new Date())), chance: YEAR_CHANCE });

/** Whether `target` is made to draw or to play: a press there launches nothing. */
const playing = (target: EventTarget | null) =>
  target instanceof Element && target.closest('[data-fireworks="off"]') !== null;

function ClickLayer() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const surface = canvas.current;
    const context = surface?.getContext('2d');
    if (!surface || !context) return;
    const inks = inksOf(surface);
    let sparks: Spark[] = [];
    let width = 0;
    let height = 0;

    const draw = () => {
      context.clearRect(0, 0, width, height);
      paint(context, sparks, inks());
    };
    const loop = ticker(() => {
      sparks = advance(sparks, Math.random);
      draw();
      return sparks.length > 0;
    });

    // The screen, in pixels of the canvas; a little wider rather than narrower, the layer cuts
    // what goes past.
    const size = () => {
      width = Math.ceil(window.innerWidth / SCALE);
      height = Math.ceil(window.innerHeight / SCALE);
      surface.width = width;
      surface.height = height;
      surface.style.width = `${width * SCALE}px`;
      surface.style.height = `${height * SCALE}px`;
      draw();
    };
    size();

    // A mini rocket from (`clientX`, `clientY`) on the screen (`clickRocket`); those of a press
    // held down change size and lean to the sides.
    const launch = (clientX: number, clientY: number, holding = false) => {
      const bloom = clickBloom(Math.random, yearNow(), holding);
      const x = clientX / SCALE;
      const y = clientY / SCALE;
      sparks.push(clickRocket(x, y, bloom, Math.random, holding));
      if (sparks.length > MOST_SPARKS) sparks = sparks.slice(-MOST_SPARKS);
      draw();
      loop.start();
    };

    // The press held down: which pointer, where it is now, and when its next rocket goes.
    let held: { id: number; x: number; y: number; timer: number } | undefined;
    // Whether the press launched its rocket itself, so that its click launches no other.
    let pressed = false;
    const again = () => {
      if (!held) return;
      launch(held.x, held.y, true);
      const [soon, late] = EVERY_MS;
      held.timer = window.setTimeout(again, soon + Math.random() * (late - soon));
    };
    const release = () => {
      if (held) window.clearTimeout(held.timer);
      held = undefined;
    };
    const down = (event: PointerEvent) => {
      release();
      pressed = false;
      if (event.button !== 0 || !event.isPrimary || playing(event.target)) return;
      const { pointerId: id, clientX: x, clientY: y } = event;
      held = { id, x, y, timer: window.setTimeout(again, HOLD_MS) };
      // A mouse or a pen launches as soon as it presses; a finger on its click, so that a finger
      // that only scrolls the page launches nothing (the browser then cancels its press).
      if (event.pointerType !== 'touch') {
        pressed = true;
        launch(x, y);
      }
    };
    const move = (event: PointerEvent) => {
      if (held?.id !== event.pointerId) return;
      held.x = event.clientX;
      held.y = event.clientY;
    };
    const up = (event: PointerEvent) => {
      if (held?.id === event.pointerId) release();
    };
    const click = (event: MouseEvent) => {
      const launched = pressed;
      pressed = false;
      // A click from the keyboard has no place on the screen.
      if (launched || event.detail === 0 || playing(event.target)) return;
      launch(event.clientX, event.clientY);
    };

    // Before the page's own handlers: a press that opens another page launches all the same.
    const listeners = [
      ['pointerdown', down],
      ['pointermove', move],
      ['pointerup', up],
      ['pointercancel', up],
      ['click', click],
    ] as const;
    for (const [type, listener] of listeners) {
      document.addEventListener(type, listener as EventListener, { capture: true, passive: true });
    }
    window.addEventListener('blur', release);
    window.addEventListener('resize', size);
    return () => {
      loop.stop();
      release();
      for (const [type, listener] of listeners) {
        document.removeEventListener(type, listener as EventListener, { capture: true });
      }
      window.removeEventListener('blur', release);
      window.removeEventListener('resize', size);
    };
  }, []);

  return (
    <div className={styles.fireworksClicks} aria-hidden="true">
      <canvas ref={canvas} className={styles.canvas} />
    </div>
  );
}

function Sky() {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const layer = box.current;
    const surface = canvas.current;
    const context = surface?.getContext('2d');
    if (!layer || !surface || !context) return;
    const inks = inksOf(layer);
    let sparks: Spark[] = [];
    let width = 0;
    let height = 0;
    let seen = true;
    // The first rocket goes up at once.
    let wait = 0;

    const draw = () => {
      context.clearRect(0, 0, width, height);
      paint(context, sparks, inks());
    };

    // From the title's bottom to a third or half of its height, anywhere across it; the bursts
    // about as large as half of the title's height, never tiny nor huge.
    const launch = () => {
      const radius = Math.min(22, Math.max(9, height * 0.42)) * (0.8 + Math.random() * 0.4);
      const x = width * (0.04 + Math.random() * 0.92);
      const to = height * (0.3 + Math.random() * 0.25);
      sparks.push(rocket(x, height + 1, to, randomBloom(radius, Math.random), Math.random));
    };
    // A rocket every half second to second and a half on a computer's wide title, less often on
    // a phone's.
    const pause = () => {
      const often = Math.min(1.6, Math.max(0.6, 250 / width));
      return Math.round((12 + Math.random() * 22) * often);
    };
    const loop = ticker(() => {
      sparks = advance(sparks, Math.random);
      wait -= 1;
      if (wait <= 0) {
        launch();
        wait = pause();
      }
      draw();
      return true;
    });

    // Only while the title is on the screen, and shown at all: la une has one for phones and one
    // for computers, and only one of them is laid out.
    const run = () => {
      if (seen && width > 0 && height > 0) loop.start();
      else loop.stop();
    };
    const size = () => {
      width = Math.ceil(layer.clientWidth / SCALE);
      height = Math.ceil(layer.clientHeight / SCALE);
      if (surface.width !== width || surface.height !== height) {
        surface.width = width;
        surface.height = height;
        surface.style.width = `${width * SCALE}px`;
        surface.style.height = `${height * SCALE}px`;
      }
      draw();
      run();
    };
    size();
    const resized = new ResizeObserver(() => size());
    resized.observe(layer);
    const watched =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver((entries) => {
            seen = entries.some((entry) => entry.isIntersecting);
            run();
          })
        : undefined;
    watched?.observe(layer);
    return () => {
      loop.stop();
      resized.disconnect();
      watched?.disconnect();
    };
  }, []);

  return (
    <div ref={box} className={styles.fireworksSky} aria-hidden="true">
      <canvas ref={canvas} className={styles.canvas} />
    </div>
  );
}
