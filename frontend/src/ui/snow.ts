// When the Christmas snow falls (ui/Snow.tsx): in its season, on every page, unless this device
// said no in the settings (« Neige de Noël »).
import { deviceChoice, useSeason } from './seasons';
import { snowSeason } from './snowfall';

/** Whether it is the snow's season, checked again every minute: open on the night of 31 January,
 *  the app stops the snow by itself. */
export function useSnowSeason(): boolean {
  return useSeason(snowSeason);
}

// This device's choice: only « off » is saved, so the snow falls everywhere else.
export const SNOW_KEY = 'sibylle.snow';

const choice = deviceChoice(SNOW_KEY);

export const chooseSnow = choice.choose;

/** Whether this device wants the snow (« Neige de Noël » in the settings). */
export const useSnowWanted = choice.useWanted;
