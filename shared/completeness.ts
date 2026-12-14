/**
 * How complete a pick looks in a feed: one point for a picture (a cover link or an uploaded
 * photo), one for a link to the original. Feeds show the most complete first, then newest.
 * Stored on the pick (otts_picks.completeness) so Directus can sort by it.
 * A supermarket logo standing in for a missing photo (shared/stores.ts) doesn't count as a picture.
 */
import { isStoreLogo } from "./stores.js";

export const MAX_COMPLETENESS = 2;

export interface CompletenessInput {
  image_url?: string | null;
  images?: readonly string[] | null;
  link_url?: string | null;
}

const filled = (s: string | null | undefined) => typeof s === "string" && s.trim() !== "";

export function completenessOf(p: CompletenessInput): number {
  const picture = (filled(p.image_url) && !isStoreLogo(p.image_url)) || (Array.isArray(p.images) && p.images.length > 0);
  return (picture ? 1 : 0) + (filled(p.link_url) ? 1 : 0);
}
