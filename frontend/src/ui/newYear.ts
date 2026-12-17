// When the New Year's fireworks show (ui/Fireworks.tsx): in their days, unless this device said no
// in the settings (« Feux d'artifice du Nouvel An »), and never without animations.
import { newYearSeason } from './fireworks';
import { useMotionReduced } from './motion';
import { deviceChoice, useSeason } from './seasons';

// On the dev server only, to try the fireworks out of their days: an address with `?nouvel-an`
// shows them in that tab until it closes, across the sign-in and the pages it opens; with
// `?nouvel-an=annee`, a click in three writes the year. Production builds leave this out.
const TRY_KEY = 'sibylle.newYear.try';

function trying(): string | null {
  if (!import.meta.env.DEV) return null;
  try {
    const asked = new URLSearchParams(window.location.search).get('nouvel-an');
    if (asked !== null) sessionStorage.setItem(TRY_KEY, asked === 'annee' ? 'annee' : 'on');
    return sessionStorage.getItem(TRY_KEY);
  } catch {
    return null;
  }
}

const tried = trying();

/** How often a click's burst writes the year that begins: once in a hundred. */
export const YEAR_CHANCE = tried === 'annee' ? 1 / 3 : 1 / 100;

/** Whether it is the fireworks' days, checked again every minute. */
export function useNewYearSeason(): boolean {
  return useSeason(newYearSeason) || tried !== null;
}

// This device's choice: only « off » is saved, so the fireworks show everywhere else.
export const FIREWORKS_KEY = 'sibylle.fireworks';

const choice = deviceChoice(FIREWORKS_KEY);

export const chooseFireworks = choice.choose;

/** Whether this device wants the fireworks (« Feux d'artifice du Nouvel An » in the settings). */
export const useFireworksWanted = choice.useWanted;

/** Whether the fireworks show now on this device. */
export function useFireworks(): boolean {
  const season = useNewYearSeason();
  const wanted = useFireworksWanted();
  const still = useMotionReduced();
  return season && wanted && !still;
}
