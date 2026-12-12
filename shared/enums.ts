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
  "supermarket_product",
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
  supermarket_product: { label: "Supermarket product", plural: "Supermarket products", noun: "product" },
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
  supermarket_product: "The one supermarket find you keep buying",
  other: "The one thing that doesn't fit a box",
};

/** The "By" field, named for each kind: who made, wrote, hosts or sells it. */
export const PICK_KIND_CREATOR: Record<PickKind, { label: string; placeholder: string }> = {
  movie: { label: "Director", placeholder: "Who directed it" },
  series: { label: "Created by", placeholder: "Creator or network" },
  book: { label: "Author", placeholder: "Who wrote it" },
  music: { label: "Artist", placeholder: "Artist or band" },
  podcast: { label: "Host", placeholder: "Host or show" },
  place: { label: "Located in", placeholder: "City or neighbourhood" },
  service: { label: "Provider", placeholder: "Company or person" },
  activity: { label: "Organised by", placeholder: "Club, company or person" },
  supermarket_product: { label: "Brand", placeholder: "Brand or supermarket" },
  other: { label: "Made by", placeholder: "Maker or brand" },
};

export const PICK_STATUSES = ["published", "draft"] as const;
export type PickStatus = (typeof PICK_STATUSES)[number];

export function isPickKind(value: unknown): value is PickKind {
  return typeof value === "string" && (PICK_KINDS as readonly string[]).includes(value);
}
