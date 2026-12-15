import type { ChangeRequestStatus, ChangeRequestType, FeedSort, MemberRole, PickKind, PickStatus, SuggestableField } from "./enums.js";

export interface PublicMember {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio?: string | null;
}

export interface Pick {
  id: string;
  kind: PickKind;
  title: string;
  creator: string | null;
  note: string | null;
  link_url: string | null;
  /** A cover image found on the linked page (https). */
  image_url?: string | null;
  /** Uploaded image ids, first is the cover. Absent while the schema migration is pending. */
  images?: string[];
  /** Category values of the pick's kind (shown as tags). Absent while the schema migration is pending. */
  categories?: string[];
  /** "My one" slots the pick holds: "*" (overall for its kind) and/or its tags. Absent before the migration. */
  my_one?: string[];
  /** Slots it held until another of the member's picks took them. */
  former_my_one?: string[];
  status: PickStatus;
  date_created: string;
  date_updated: string | null;
  member: PublicMember;
}

export interface Me extends PublicMember {
  is_admin: boolean;
  /** Editors and admins review suggested changes; admins assign roles. */
  role: MemberRole;
  /** Private contact email; null when not set. Absent before the field's migration. */
  email?: string | null;
  /** The home feed's kinds and tags (shared/feed.ts); [] shows everything. */
  feed_filters: string[];
}

export interface MeResponse {
  member: Me;
}

export interface FeedResponse {
  picks: Pick[];
  page: number;
  hasMore: boolean;
  /** How many match in all; sent with page 1 only. */
  total?: number;
  /** Signed out: only the first ANON_PREVIEW_LIMIT are sent; signing in shows the rest. */
  preview?: boolean;
}

export interface ProfileResponse {
  member: PublicMember;
  /** One page of everything they've shared, newest first (their ones included). */
  picks: Pick[];
  page: number;
  hasMore: boolean;
  /** How many they've shared in all. */
  total: number;
  /** Their ones (page 1 only; later pages send []). */
  ones: Pick[];
}

export interface Comment {
  id: string;
  body: string;
  date_created: string;
  member: PublicMember;
  /** Whether the viewer may delete it: its author, the pick's owner, or an admin. */
  can_delete: boolean;
}

/** Likes and comments on one pick, as the viewer sees them. */
export interface PickSocial {
  /** False while the migration that adds likes and comments is pending. */
  available: boolean;
  likes: number;
  liked: boolean;
  dislikes: number;
  disliked: boolean;
  /** False while the migration that adds dislikes is pending (likes still work). */
  dislikes_available: boolean;
  /** Whether the viewer may like and comment (signed in, and the pick is published). */
  can_interact: boolean;
  comments: Comment[];
}

/** The picks a member likes, most recently liked first. */
/** Discover mode: other members' picks the viewer hasn't liked yet, newest first. */
export interface DiscoverResponse {
  /** False while the migration that adds likes is pending: nothing can be liked yet. */
  available: boolean;
  picks: Pick[];
  /** Signed out: a first look of up to ANON_PREVIEW_LIMIT cards, nothing can be liked. */
  preview?: boolean;
  /** With a preview: how many there are in all. */
  total?: number;
}

export interface FavoritesResponse {
  /** False while the migration that adds likes is pending. */
  available: boolean;
  /** One page, most recently liked first. */
  picks: Pick[];
  page: number;
  hasMore: boolean;
  /** How many liked items there are in all (that the viewer can still see may be fewer). */
  total: number;
}

export interface MyPicksResponse {
  /** One page of everything the member shared, drafts included, newest first. */
  picks: Pick[];
  page: number;
  hasMore: boolean;
  total: number;
  /** How many of each kind they've shared (page 1 only; later pages send {}). */
  counts: Partial<Record<PickKind, number>>;
}

/** A pick's reactions after a like or dislike: a member's like and dislike exclude each other. */
export interface LikeResponse {
  likes: number;
  liked: boolean;
  dislikes: number;
  disliked: boolean;
}

export interface SimilarResponse {
  picks: Pick[];
}

/** A neighbour in the list an item page steps through with Previous / Next. */
export interface AdjacentPick {
  id: string;
  title: string;
}

/** The items before and after one in feed order, within its type and (when it has one) a tag. */
export interface AdjacentResponse {
  kind: string;
  /** The tag the list is limited to, or null for the whole type. */
  category: string | null;
  prev: AdjacentPick | null;
  next: AdjacentPick | null;
}

/** One pick in a feed section, with what put it there. */
export interface SectionItem {
  pick: Pick;
  /** Likes counted for the section: the last week for trending, ever for most loved. */
  likes: number;
  /** Comments counted the same way (trending only; 0 elsewhere). */
  comments: number;
}

/** The feed's spotlight: three short lists that change from day to day. */
export interface FeedSectionsResponse {
  /** Most liked and talked about in the last 7 days; topped up with recent picks with a picture. */
  trending: SectionItem[];
  /** The newest picks. */
  fresh: SectionItem[];
  /** Most liked ever. */
  loved: SectionItem[];
}

export interface LinkPreview {
  url: string;
  title: string | null;
  description: string | null;
  image: string | null;
  siteName: string | null;
  /** Author, director, artist or brand, when the page names one. */
  creator: string | null;
  /** The kind the page most likely describes (from og:type and the site), when it's clear. */
  kind: PickKind | null;
}

export interface UploadedImage {
  id: string;
}

export interface AppStatus {
  status: "healthy" | "degraded" | "down";
  pendingMigration: string[];
  directus: "ok" | "unreachable";
  checkedAt: string;
}

export interface ApiErrorBody {
  error: string;
  code: string;
  details?: unknown;
}

/** The suggested value of one field next to what it was when suggested, and what it is now. */
export interface FieldChange {
  field: SuggestableField;
  before: unknown;
  after: unknown;
  /** The pick's value today; differs from `before` when the pick changed since. */
  now: unknown;
}

export interface ChangeRequest {
  id: string;
  /** "edit": apply `changes`; "removal": delete the pick. */
  type: ChangeRequestType;
  /** Null once the pick has been removed. */
  pick: { id: string; title: string; kind: PickKind } | null;
  /** The pick's title when the request was made (kept after a removal). */
  pick_title: string | null;
  /** Who suggested it. */
  member: { id: string; username: string };
  owner: { id: string; username: string } | null;
  changes: FieldChange[];
  message: string | null;
  status: ChangeRequestStatus;
  reviewer: { id: string; username: string } | null;
  review_note: string | null;
  date_reviewed: string | null;
  date_created: string;
  /** Whether the viewer may approve or reject it (while pending). */
  can_review: boolean;
}

export interface ChangeRequestList {
  /** False while the migration that adds suggestions is pending. */
  available: boolean;
  requests: ChangeRequest[];
  page: number;
  hasMore: boolean;
  total: number;
}

export interface StaffMember {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  role: MemberRole;
  /** Admin through the Directus is_admin flag: their role can't be changed here. */
  locked: boolean;
}

/** A collection's feed search, as the feed's own address would carry it. */
export interface CollectionSearch {
  q?: string;
  show?: string;
  img?: true;
  link?: true;
  sort?: FeedSort;
}

/** A cover for a collection's mosaic: the pick's type and pictures only, never its text. */
export interface CollectionCover {
  kind: PickKind;
  image_url: string | null;
  images: string[];
}

/** What everyone sees of a collection, signed in or not. */
export interface CollectionSummary {
  slug: string;
  emoji: string | null;
  title: string;
  title_tr: string | null;
  description: string | null;
  description_tr: string | null;
  featured: boolean;
  /** How many published picks it holds. */
  count: number;
  /** The types in it, most first. */
  kinds: PickKind[];
  /** A few pictured picks, for the signed-out preview on a collection's own page (empty in the list). */
  covers: CollectionCover[];
  search: CollectionSearch;
  created_at: string | null;
}

export interface CollectionsResponse {
  collections: CollectionSummary[];
}

export interface CollectionDetailResponse {
  collection: CollectionSummary;
  byKind: Array<{ kind: PickKind; count: number }>;
}
