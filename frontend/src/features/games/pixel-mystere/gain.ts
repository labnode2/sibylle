// What finding the word pays now follows the pixels shown, worked out here as the server does
// (`revealed_at` and `pixel_gain` in backend/src/sibylle/domain/minigames.py, keep them the same)
// so that the page and la une count it down to the minute along with their countdown: the pixels
// go in a line from the anchor to all of them at `ends_at`, and the gain from 50 laurels with none
// to 3 with all of them. The server's `gain_now` is the figure at the last fetch.
import { useNow } from '../../../ui/Countdown';
import type { PixelStatus } from '../api';

const START_GAIN = 50;
const END_GAIN = 3;

/** The pixels shown at `now`: `anchor + ceil((total − anchor) × elapsed / duration)`, all of
 *  them from `ends_at` on; null without an anchor (a drawing not in play). */
export function shownAt(status: PixelStatus, now: number): number | null {
  if (!status.reveal_anchor_at || status.reveal_anchor_count == null || !status.ends_at)
    return null;
  const total = status.size * status.size;
  const anchorAt = new Date(status.reveal_anchor_at).getTime();
  const end = new Date(status.ends_at).getTime();
  if (now >= end) return total;
  const anchor = Math.min(Math.max(status.reveal_anchor_count, 0), total);
  if (now <= anchorAt) return anchor;
  return anchor + Math.ceil(((total - anchor) * (now - anchorAt)) / (end - anchorAt));
}

/** `50 − round(47 × shown / total)`, a half rounded up to the finder's loss. */
export function gainFor(shown: number, total: number): number {
  const done = Math.min(Math.max(shown, 0), total);
  return START_GAIN - Math.floor(((START_GAIN - END_GAIN) * done * 2 + total) / (2 * total));
}

export function gainAt(status: PixelStatus, now: number): number | null {
  if (status.gain_now == null) return null;
  const shown = shownAt(status, now);
  return shown == null ? status.gain_now : gainFor(shown, status.size * status.size);
}

/** The laurels whoever finds the word now would win, refreshed every 15 seconds. */
export function useGainNow(status: PixelStatus | null): number | null {
  const now = useNow(15_000);
  return status ? gainAt(status, now) : null;
}
