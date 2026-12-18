import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { api, unwrap } from '../../api/client';
import { useTopic } from '../../api/realtime';
import type { components } from '../../api/schema';
import i18n from '../../i18n';
import { toast } from '../../ui/Toaster';
import { orgKey } from '../orgs/api';
import { catalogKey } from '../profile/api';

export type Games = components['schemas']['Games'];
export type Game = Games['scheduled'][number];
export type GameSchedule = components['schemas']['GameSchedule'];
/** Wordle's level of a newsroom: 1 Facile, 2 Normal, 3 Difficile. */
export type WordleLevel = GameSchedule['wordle_level'];
export type RunnerStatus = components['schemas']['RunnerStatus'];
export type PixelStatus = components['schemas']['PixelStatus'];
export type WordleStatus = components['schemas']['WordleStatus'];
export type PixelPuzzleIn = components['schemas']['PixelPuzzleIn'];
export type PixelPuzzlePatch = components['schemas']['PixelPuzzlePatch'];
export type PixelQueueItem = components['schemas']['PixelQueueItem'];
export type PixelMuseumItem = components['schemas']['PixelMuseumItem'];
export type WheelStatus = components['schemas']['WheelStatus'];
export type WheelSpin = components['schemas']['WheelSpinOut'];
export type WheelSlice = WheelSpin['slice'];
export type WheelPrize = NonNullable<WheelSpin['prize']>;
export type WheelOutcome = NonNullable<components['schemas']['WheelForce']['outcome']>;

/** Every game, in the order the server lists them. */
export const GAMES: readonly Game[] = ['runner', 'pixel'];
/** Wordle's levels, from the easiest. */
export const WORDLE_LEVELS: readonly WordleLevel[] = [1, 2, 3];

export const gamesKey = (orgId: string) => ['games', orgId] as const;
// Under the games' key, so that whatever refreshes the games refreshes it too.
// Under the games' key too: playing a try refreshes the card of la une.
const wordleKey = (orgId: string) => [...gamesKey(orgId), 'wordle'] as const;
const pixelKey = (orgId: string) => [...gamesKey(orgId), 'pixel'] as const;
// Under the games' key too: whatever refreshes them, a game ending first, refreshes the museum.
const museumKey = (orgId: string) => [...gamesKey(orgId), 'pixel-museum'] as const;
const queueKey = (orgId: string) => ['pixel-queue', orgId] as const;
// Under the games' key too: la une's line of the wheel and its page refresh together.
const wheelKey = (orgId: string) => [...gamesKey(orgId), 'wheel'] as const;
const scheduleKey = (orgId: string) => ['game-schedule', orgId] as const;
const GAME_EVENTS = new Set([
  'games.runner.updated',
  'games.pixel.revealed',
  'games.pixel.found',
  'games.pixel.finished',
  'games.pixel.edited',
  'games.schedule.changed',
  // A Scoop: a spin on the house for the whole newsroom.
  'wheel.scoop',
]);

/** The games of the week, live: a run finished, pixels shown, a word found, a game ended, the
 *  description of the drawing in play changed, the week's games changed by the editor. */
export function useGames(orgId: string) {
  const client = useQueryClient();
  useTopic(`org:${orgId}`, (event) => {
    if (GAME_EVENTS.has(event.event)) {
      void client.invalidateQueries({ queryKey: gamesKey(orgId) });
    }
    if (event.event === 'games.pixel.finished' || event.event === 'games.pixel.revealed') {
      void client.invalidateQueries({ queryKey: queueKey(orgId) });
    }
  });
  return useQuery({
    queryKey: gamesKey(orgId),
    queryFn: () =>
      unwrap(api.GET('/api/orgs/{org_id}/games', { params: { path: { org_id: orgId } } })),
  });
}

/** Pixel mystère as its own page shows it: the whole drawing and the word for whoever found it
 *  or drew it, which the games of la une leave out. Live with the games. */
export function usePixel(orgId: string) {
  return useQuery({
    queryKey: pixelKey(orgId),
    queryFn: () =>
      unwrap(api.GET('/api/orgs/{org_id}/games/pixel', { params: { path: { org_id: orgId } } })),
  });
}

export function useStartRun(orgId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/api/orgs/{org_id}/games/runner/runs', { params: { path: { org_id: orgId } } }),
      ),
    // One attempt fewer, even if the run is never finished.
    onSettled: () => void client.invalidateQueries({ queryKey: gamesKey(orgId) }),
  });
}

export function useFinishRun(orgId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      runId,
      score,
      durationMs,
    }: {
      runId: string;
      score: number;
      durationMs: number;
    }) =>
      unwrap(
        api.POST('/api/orgs/{org_id}/games/runner/runs/{run_id}/finish', {
          params: { path: { org_id: orgId, run_id: runId } },
          body: { score, duration_ms: durationMs },
        }),
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: gamesKey(orgId) });
      void client.invalidateQueries({ queryKey: orgKey(orgId) });
    },
    meta: { quiet: true },
    onError: () => toast.error(i18n.t('games:runner.failed')),
  });
}

export function useGuess(orgId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (word: string) =>
      unwrap(
        api.POST('/api/orgs/{org_id}/games/pixel/guesses', {
          params: { path: { org_id: orgId } },
          body: { word },
        }),
      ),
    onSuccess: (answer) => {
      void client.invalidateQueries({ queryKey: gamesKey(orgId) });
      if (answer.correct) void client.invalidateQueries({ queryKey: orgKey(orgId) });
    },
  });
}

/** Pixel mystère's museum: the drawings whose game is over, the latest first, whole and with
 *  their word. Live: a game that ends brings its drawing in. */
export function usePixelMuseum(orgId: string) {
  const client = useQueryClient();
  useTopic(`org:${orgId}`, (event) => {
    if (event.event === 'games.pixel.finished') {
      void client.invalidateQueries({ queryKey: museumKey(orgId) });
    }
  });
  return useQuery({
    queryKey: museumKey(orgId),
    queryFn: () =>
      unwrap(
        api.GET('/api/orgs/{org_id}/games/pixel/museum', { params: { path: { org_id: orgId } } }),
      ),
  });
}

/** The drawings to come and the one in play, each with who drew it, for the journalists. */
export function usePixelQueue(orgId: string, enabled: boolean) {
  return useQuery({
    queryKey: queueKey(orgId),
    queryFn: () =>
      unwrap(
        api.GET('/api/orgs/{org_id}/games/pixel/puzzles', { params: { path: { org_id: orgId } } }),
      ),
    enabled,
  });
}

export function usePostPuzzle(orgId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: PixelPuzzleIn) =>
      unwrap(
        api.POST('/api/orgs/{org_id}/games/pixel/puzzles', {
          params: { path: { org_id: orgId } },
          body,
        }),
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: gamesKey(orgId) });
      void client.invalidateQueries({ queryKey: queueKey(orgId) });
    },
  });
}

/** Its author changes a drawing: any of it while it waits, only its description in play. Then
 *  the drawing in play (under the games' key, la une's card too) and the queue are fetched again. */
export function useEditPuzzle(orgId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ puzzleId, ...body }: PixelPuzzlePatch & { puzzleId: string }) =>
      unwrap(
        api.PATCH('/api/orgs/{org_id}/games/pixel/puzzles/{puzzle_id}', {
          params: { path: { org_id: orgId, puzzle_id: puzzleId } },
          body,
        }),
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: gamesKey(orgId) });
      void client.invalidateQueries({ queryKey: queueKey(orgId) });
    },
  });
}

/** The editor's planning: an ordinary week, then this week and the three after it. */
export function useGameSchedule(orgId: string) {
  return useQuery({
    queryKey: scheduleKey(orgId),
    queryFn: () =>
      unwrap(api.GET('/api/orgs/{org_id}/games/schedule', { params: { path: { org_id: orgId } } })),
  });
}

/** A change of the planning answers with the whole planning; this week's games may change too. */
function useScheduleChange<T>(
  orgId: string,
  change: (input: T) => Promise<GameSchedule>,
  success = 'admin:games.saved',
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (schedule) => {
      client.setQueryData(scheduleKey(orgId), schedule);
      void client.invalidateQueries({ queryKey: gamesKey(orgId) });
    },
    meta: { success },
  });
}

/** The games of an ordinary week, from next week on. */
export function useSetOrdinaryWeek(orgId: string) {
  return useScheduleChange(orgId, (games: Game[]) =>
    unwrap(
      api.PUT('/api/orgs/{org_id}/games/schedule/default', {
        params: { path: { org_id: orgId } },
        body: { games },
      }),
    ),
  );
}

/** Games of its own for a week (its Monday, `AAAA-MM-JJ`). */
export function usePlanWeek(orgId: string) {
  return useScheduleChange(orgId, ({ week, games }: { week: string; games: Game[] }) =>
    unwrap(
      api.PUT('/api/orgs/{org_id}/games/schedule/weeks/{week_start}', {
        params: { path: { org_id: orgId, week_start: week } },
        body: { games },
      }),
    ),
  );
}

/** Wordle's level, from tomorrow's word on. */
export function useSetWordleLevel(orgId: string) {
  return useScheduleChange(
    orgId,
    (level: WordleLevel) =>
      unwrap(
        api.PUT('/api/orgs/{org_id}/games/wordle/level', {
          params: { path: { org_id: orgId } },
          body: { level },
        }),
      ),
    'admin:games.wordle.saved',
  );
}

/** An upcoming week back to an ordinary week. */
export function useUnplanWeek(orgId: string) {
  return useScheduleChange(orgId, (week: string) =>
    unwrap(
      api.DELETE('/api/orgs/{org_id}/games/schedule/weeks/{week_start}', {
        params: { path: { org_id: orgId, week_start: week } },
      }),
    ),
  );
}

/** The member's Wordle of the day, kept by the server. Asked again whenever the page shows
 *  again, back on the tab or the app, however fresh: a try may have been played meanwhile, in
 *  another tab, or kept by the server while its answer never came back. */
export function useWordle(orgId: string) {
  return useQuery({
    queryKey: wordleKey(orgId),
    queryFn: () =>
      unwrap(api.GET('/api/orgs/{org_id}/games/wordle', { params: { path: { org_id: orgId } } })),
    refetchOnWindowFocus: 'always',
  });
}

/** One try: the answer is the whole game of the day, with the colours of every try. A try that
 *  fails, refused or unanswered, asks for the game again: the server may have kept it all the
 *  same, or have more tries than the grid (another tab), or have ended the game. */
export function useWordleGuess(orgId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (word: string) =>
      unwrap(
        api.POST('/api/orgs/{org_id}/games/wordle/guesses', {
          params: { path: { org_id: orgId } },
          body: { word },
        }),
      ),
    meta: { quiet: true },
    onSuccess: (game) => {
      client.setQueryData(wordleKey(orgId), game);
      void client.invalidateQueries({ queryKey: gamesKey(orgId) });
      if (game.state === 'won') void client.invalidateQueries({ queryKey: orgKey(orgId) });
    },
    onError: () => void client.invalidateQueries({ queryKey: wordleKey(orgId) }),
  });
}

/** La roue de la fortune as its page shows it: the spins there are, the sectors and the chest's
 *  prizes with their weights, the coupons waiting and the Wordle wins still to double. */
export function useWheel(orgId: string) {
  return useQuery({
    queryKey: wheelKey(orgId),
    queryFn: () =>
      unwrap(api.GET('/api/orgs/{org_id}/games/wheel', { params: { path: { org_id: orgId } } })),
  });
}

/** One spin, drawn by the server. The page shows the wheel turning, and the chest opening, before
 *  it calls `settle`, which refreshes what the spin changed: the games, the laurels and coins of
 *  the date bar, and the catalog's prices for a coupon. */
export function useSpin(orgId: string) {
  const client = useQueryClient();
  const spin = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/api/orgs/{org_id}/games/wheel/spins', { params: { path: { org_id: orgId } } }),
      ),
  });
  const settle = useCallback(() => {
    void client.invalidateQueries({ queryKey: gamesKey(orgId) });
    void client.invalidateQueries({ queryKey: orgKey(orgId) });
    void client.invalidateQueries({ queryKey: catalogKey(orgId) });
  }, [client, orgId]);
  return { spin, settle };
}

/** On the dev server only: the outcome every spin gets, chosen on the wheel's page; null for
 *  chance. The server keeps it, in development only, until chance again. */
export function useWheelForce(orgId: string) {
  const client = useQueryClient();
  const key = [...wheelKey(orgId), 'force'] as const;
  const force = useQuery({
    queryKey: key,
    queryFn: () =>
      unwrap(
        api.GET('/api/orgs/{org_id}/games/wheel/force', { params: { path: { org_id: orgId } } }),
      ),
    enabled: import.meta.env.DEV,
    retry: false,
  });
  const choose = useMutation({
    mutationFn: (outcome: WheelOutcome | null) =>
      unwrap(
        api.PUT('/api/orgs/{org_id}/games/wheel/force', {
          params: { path: { org_id: orgId } },
          body: { outcome },
        }),
      ),
    onSuccess: (data) => client.setQueryData(key, data),
  });
  return { force, choose };
}
