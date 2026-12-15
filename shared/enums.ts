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
  "supermarket_product",
  "clothing",
  "recipe",
  "electronics",
] as const;
export type PickKind = (typeof PICK_KINDS)[number];

/**
 * The order of the type filters on the feed, search and Discover: most items first, as counted
 * in Directus on 13 Dec 2026 (supermarket 1154, places 889, recipes 358, services 163,
 * electronics 146, books 14, series 9, movies 3, podcasts 2, music 0, clothing 0). Set once by hand.
 */
export const FILTER_KIND_ORDER: readonly PickKind[] = [
  "supermarket_product",
  "place",
  "recipe",
  "service",
  "electronics",
  "book",
  "series",
  "movie",
  "podcast",
  "music",
  "clothing",
];


/** Singular/plural display labels plus the noun used in "A film, a book" headlines. */
export const PICK_KIND_LABELS: Record<PickKind, { label: string; plural: string; noun: string }> = {
  movie: { label: "Movie", plural: "Movies", noun: "film" },
  series: { label: "Series", plural: "Series", noun: "series" },
  book: { label: "Book", plural: "Books", noun: "book" },
  music: { label: "Music", plural: "Music", noun: "record" },
  podcast: { label: "Podcast", plural: "Podcasts", noun: "podcast" },
  place: { label: "Place", plural: "Places", noun: "place" },
  service: { label: "Service", plural: "Services", noun: "service" },
  supermarket_product: { label: "Supermarket product", plural: "Supermarket products", noun: "product" },
  clothing: { label: "Clothing", plural: "Clothing", noun: "piece" },
  recipe: { label: "Recipe", plural: "Recipes", noun: "recipe" },
  electronics: { label: "Electronics", plural: "Electronics", noun: "gadget" },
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
  supermarket_product: "The one supermarket find you keep buying",
  clothing: "The one piece you'd buy again in every colour",
  recipe: "The one recipe you cook again and again",
  electronics: "The one gadget you couldn't do without",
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
  supermarket_product: { label: "Brand", placeholder: "Brand or supermarket" },
  clothing: { label: "Brand", placeholder: "Brand or shop" },
  recipe: { label: "Recipe by", placeholder: "Cook, chef or website" },
  electronics: { label: "Brand", placeholder: "Brand or maker" },
};

export const PICK_STATUSES = ["published", "draft"] as const;
/** A curated collection: only published ones are shown. */
export const COLLECTION_STATUSES = ["published", "draft"] as const;
export type CollectionStatus = (typeof COLLECTION_STATUSES)[number];
export type PickStatus = (typeof PICK_STATUSES)[number];

export function isPickKind(value: unknown): value is PickKind {
  return typeof value === "string" && (PICK_KINDS as readonly string[]).includes(value);
}

/** What a member may do beyond their own picks. Editors and admins review suggested changes; admins also assign roles. */
export const MEMBER_ROLES = ["member", "editor", "admin"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];
export const MEMBER_ROLE_LABELS: Record<MemberRole, string> = { member: "Member", editor: "Editor", admin: "Admin" };

export function isMemberRole(value: unknown): value is MemberRole {
  return typeof value === "string" && (MEMBER_ROLES as readonly string[]).includes(value);
}

/** A suggested change waits for review, then is approved (applied to the pick) or rejected. */
/** A change request either edits a pick or asks for it to be removed. */
export const CHANGE_REQUEST_TYPES = ["edit", "removal"] as const;
export type ChangeRequestType = (typeof CHANGE_REQUEST_TYPES)[number];

export const CHANGE_REQUEST_STATUSES = ["pending", "approved", "rejected"] as const;
export type ChangeRequestStatus = (typeof CHANGE_REQUEST_STATUSES)[number];

/** The pick fields someone else may suggest a change to. Photos stay with the owner. */
export const SUGGESTABLE_FIELDS = ["kind", "title", "creator", "note", "link_url", "image_url", "categories"] as const;
export type SuggestableField = (typeof SUGGESTABLE_FIELDS)[number];

/** The feed's orders. "best": a picture and a link first, then newest (the default). */
export const FEED_SORTS = ["best", "title", "newest", "oldest", "most_liked", "least_liked"] as const;
export type FeedSort = (typeof FEED_SORTS)[number];
export const FEED_SORT_LABELS: Record<FeedSort, string> = {
  best: "Best first",
  title: "Name A–Z",
  newest: "Newest first",
  oldest: "Oldest first",
  most_liked: "Most liked",
  least_liked: "Least liked",
};
export const isFeedSort = (v: unknown): v is FeedSort => typeof v === "string" && (FEED_SORTS as readonly string[]).includes(v);
