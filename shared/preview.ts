/**
 * What a signed-out visitor can see before being asked to join: the first results of a feed or
 * search, and the first cards in Discover. Enforced by the server; the client only explains it.
 */
export const ANON_PREVIEW_LIMIT = 25;

/** How many more a visitor would see by signing in (never negative). */
export const remainingAfterPreview = (total: number | undefined, shown: number): number => Math.max(0, (total ?? 0) - shown);
