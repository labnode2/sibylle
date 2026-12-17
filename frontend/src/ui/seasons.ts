// What the seasonal effects share, the Christmas snow (ui/snow.ts) and the New Year's fireworks
// (ui/newYear.ts): whether it is their season, checked again every minute, and this device's
// choice in the settings, where only « off » is saved, so that they show everywhere else.
import { useEffect, useState, useSyncExternalStore } from 'react';

/** Whether `inSeason` holds now, checked again every minute: open on the season's last night,
 *  the app stops the effect by itself. */
export function useSeason(inSeason: (date: Date) => boolean): boolean {
  const [season, setSeason] = useState(() => inSeason(new Date()));
  useEffect(() => {
    const timer = window.setInterval(() => setSeason(inSeason(new Date())), 60_000);
    return () => window.clearInterval(timer);
  }, [inSeason]);
  return season;
}

/** This device's choice for an effect, kept under `key`: `choose` saves it, `useWanted` follows
 *  it in every page open on the device's tab. */
export function deviceChoice(key: string) {
  const read = () => {
    try {
      return localStorage.getItem(key) !== 'off';
    } catch {
      return true;
    }
  };
  let wanted = read();
  const listeners = new Set<() => void>();
  const subscribe = (onChange: () => void) => {
    listeners.add(onChange);
    return () => listeners.delete(onChange);
  };
  return {
    choose(on: boolean) {
      wanted = on;
      try {
        if (on) localStorage.removeItem(key);
        else localStorage.setItem(key, 'off');
      } catch {
        // private browsing or blocked storage: the choice lasts until the tab closes
      }
      listeners.forEach((listener) => listener());
    },
    useWanted(): boolean {
      return useSyncExternalStore(subscribe, () => wanted);
    },
  };
}
