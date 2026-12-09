// When the Christmas snow falls (ui/Snow.tsx): in its season, unless this device said no in the
// settings (« Neige de Noël »), and never on a page that keeps it away, a game or a pixel editor,
// where a falling pixel could pass for one of the drawing's.
import { useEffect, useState, useSyncExternalStore } from 'react';

import { snowSeason } from './snowfall';

/** Whether it is the snow's season, checked again every minute: open on the night of 31 January,
 *  the app stops the snow by itself. */
export function useSnowSeason(): boolean {
  const [season, setSeason] = useState(() => snowSeason(new Date()));
  useEffect(() => {
    const timer = window.setInterval(() => setSeason(snowSeason(new Date())), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return season;
}

// This device's choice: only « off » is saved, so the snow falls everywhere else.
export const SNOW_KEY = 'sibylle.snow';

function readChoice(): boolean {
  try {
    return localStorage.getItem(SNOW_KEY) !== 'off';
  } catch {
    return true;
  }
}

let wanted = readChoice();
const choiceListeners = new Set<() => void>();

function subscribeChoice(onChange: () => void) {
  choiceListeners.add(onChange);
  return () => choiceListeners.delete(onChange);
}

export function chooseSnow(on: boolean) {
  wanted = on;
  try {
    if (on) localStorage.removeItem(SNOW_KEY);
    else localStorage.setItem(SNOW_KEY, 'off');
  } catch {
    // private browsing or blocked storage: the choice lasts until the tab closes
  }
  choiceListeners.forEach((listener) => listener());
}

/** Whether this device wants the snow (« Neige de Noël » in the settings). */
export function useSnowWanted(): boolean {
  return useSyncExternalStore(subscribeChoice, () => wanted);
}

// The pages on screen that keep the snow away.
let keptAway = 0;
const awayListeners = new Set<() => void>();

function subscribeAway(onChange: () => void) {
  awayListeners.add(onChange);
  return () => awayListeners.delete(onChange);
}

/** No snow while the calling component is on screen. */
export function useNoSnow() {
  useEffect(() => {
    keptAway += 1;
    awayListeners.forEach((listener) => listener());
    return () => {
      keptAway -= 1;
      awayListeners.forEach((listener) => listener());
    };
  }, []);
}

/** Whether a page on screen keeps the snow away. */
export function useSnowKeptAway(): boolean {
  return useSyncExternalStore(subscribeAway, () => keptAway > 0);
}
