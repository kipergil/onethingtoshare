/**
 * Discover mode's rules that don't need a browser: when a drag counts as a swipe, and the
 * list of skipped picks kept on this device.
 */

export type SwipeAction = "like" | "skip";

/** How far (px) a card must be dragged, or how fast (px/s) flicked, to count. */
export const SWIPE_DISTANCE = 110;
export const SWIPE_VELOCITY = 600;

/**
 * A drag that ends far enough, or is flicked fast enough, decides the card: right likes,
 * left skips. A fast flick the other way from where the card sits wins, so a member can
 * change their mind mid-drag.
 */
export function swipeDecision(offsetX: number, velocityX: number): SwipeAction | null {
  if (velocityX >= SWIPE_VELOCITY) return "like";
  if (velocityX <= -SWIPE_VELOCITY) return "skip";
  if (offsetX >= SWIPE_DISTANCE) return "like";
  if (offsetX <= -SWIPE_DISTANCE) return "skip";
  return null;
}

/** Skips are remembered per member on this device, the most recent last, up to this many. */
export const MAX_SKIPS = 1000;

export const skipsKey = (memberId: string) => `otts:discover-skips:${memberId}`;

/** Adds a skip (moving a repeat to the end) and drops the oldest past the cap. */
export function addSkip(skips: readonly string[], id: string, cap = MAX_SKIPS): string[] {
  const next = [...skips.filter((s) => s !== id), id];
  return next.length > cap ? next.slice(next.length - cap) : next;
}

export function removeSkip(skips: readonly string[], id: string): string[] {
  return skips.filter((s) => s !== id);
}

type KeyStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Reads the list; anything unreadable counts as no skips rather than breaking the page. */
export function loadSkips(store: KeyStore | undefined, memberId: string): string[] {
  try {
    const raw = store?.getItem(skipsKey(memberId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string").slice(-MAX_SKIPS) : [];
  } catch {
    return [];
  }
}

export function saveSkips(store: KeyStore | undefined, memberId: string, skips: readonly string[]) {
  try {
    if (skips.length) store?.setItem(skipsKey(memberId), JSON.stringify(skips));
    else store?.removeItem(skipsKey(memberId));
  } catch {
    // Private mode or a full quota: skips just won't outlive the page.
  }
}
