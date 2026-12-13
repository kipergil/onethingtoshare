/**
 * Payload shaping. An omitted field and an explicit null are different things:
 * a key that the caller did not touch must be ABSENT from the update, not null,
 * otherwise editing a pick's title would silently clear fields it never touched.
 */
import type { PickCreateInput, PickUpdateInput, ProfileUpdateInput } from "../../shared/schemas.js";
import type { MemberPatch, PickPatch, PickWrite } from "../storage.js";

const PICK_UPDATABLE = ["kind", "title", "creator", "note", "link_url", "image_url", "images", "categories", "status"] as const;
const PROFILE_UPDATABLE = ["username", "display_name", "bio", "email", "feed_filters"] as const;

function pickDefined<T extends object, K extends keyof T>(input: T, keys: readonly K[]): Partial<Pick<T, K>> {
  const out: Partial<Pick<T, K>> = {};
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(input, key) && input[key] !== undefined) out[key] = input[key];
  }
  return out;
}

/** Build a pick update: only keys the caller sent; explicit nulls are kept (they mean "clear it"). */
export function shapePickUpdate(input: PickUpdateInput): PickPatch {
  const patch = pickDefined(input, PICK_UPDATABLE) as PickPatch;
  // Removing every photo stores null, not [], so "has a picture" can be filtered exactly (a JSON column
  // allows _nnull but not _nempty).
  if (Array.isArray(patch.images) && patch.images.length === 0) (patch as Record<string, unknown>).images = null;
  return patch;
}

/** Build a profile update; is_admin and identity fields can never come from here. */
export function shapeProfileUpdate(input: ProfileUpdateInput): MemberPatch {
  return pickDefined(input, PROFILE_UPDATABLE) as MemberPatch;
}

/** Build a pick create. Optional fields the member left empty are omitted rather than sent as null. */
export function shapePickCreate(memberId: string, input: PickCreateInput): PickWrite {
  const base: PickWrite = {
    member: memberId,
    kind: input.kind,
    title: input.title,
    creator: input.creator ?? null,
    note: input.note ?? null,
    link_url: input.link_url ?? null,
    status: input.status ?? "published",
  };
  if (input.image_url) base.image_url = input.image_url;
  // Only sent when there are images: a pick without any must still save while the
  // `images` column is pending a migration.
  if (input.images?.length) base.images = input.images;
  // Same for categories: only sent when there are some.
  if (input.categories?.length) base.categories = input.categories;
  return base;
}
