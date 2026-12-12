/**
 * Every enum lives here, once. The Directus schema definitions build their
 * select-field choices from these arrays, the server validates against them,
 * and the client renders them — so the database and the UI cannot disagree.
 */

export const PICK_KINDS = [
  "movie",
  "series",
  "book",
  "music",
  "podcast",
  "place",
  "service",
  "activity",
  "other",
] as const;
export type PickKind = (typeof PICK_KINDS)[number];

/** Singular/plural display labels plus the noun used in "A film, a book" headlines. */
export const PICK_KIND_LABELS: Record<PickKind, { label: string; plural: string; noun: string }> = {
  movie: { label: "Movie", plural: "Movies", noun: "film" },
  series: { label: "Series", plural: "Series", noun: "series" },
  book: { label: "Book", plural: "Books", noun: "book" },
  music: { label: "Music", plural: "Music", noun: "record" },
  podcast: { label: "Podcast", plural: "Podcasts", noun: "podcast" },
  place: { label: "Place", plural: "Places", noun: "place" },
  service: { label: "Service", plural: "Services", noun: "service" },
  activity: { label: "Activity", plural: "Activities", noun: "activity" },
  other: { label: "Other", plural: "Other", noun: "thing" },
};

/** The prompt each kind asks the member. */
export const PICK_KIND_PROMPTS: Record<PickKind, string> = {
  movie: "The one film you'd tell everyone to watch",
  series: "The one series worth the binge",
  book: "The one book you'd press into a friend's hands",
  music: "The one album or song on repeat",
  podcast: "The one podcast you never skip",
  place: "The one place worth the trip",
  service: "The one service you'd vouch for",
  activity: "The one thing you'd tell people to go and do",
  other: "The one thing that doesn't fit a box",
};

export const PICK_STATUSES = ["published", "draft"] as const;
export type PickStatus = (typeof PICK_STATUSES)[number];

export const TIERS = ["free", "plus"] as const;
export type Tier = (typeof TIERS)[number];

export const TIER_LABELS: Record<Tier, string> = { free: "Free", plus: "Plus" };

export function isPickKind(value: unknown): value is PickKind {
  return typeof value === "string" && (PICK_KINDS as readonly string[]).includes(value);
}
