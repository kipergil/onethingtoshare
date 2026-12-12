/**
 * Payload shaping. An omitted field and an explicit null are different things:
 * a key that the caller did not touch must be ABSENT from the update, not null,
 * otherwise editing a pick's title would silently clear fields it never touched.
 */
import type { PickCreateInput, PickUpdateInput, ProfileUpdateInput } from "../../shared/schemas.js";
import type { MemberPatch, PickPatch, PickWrite } from "../storage.js";

const PICK_UPDATABLE = ["kind", "title", "creator", "note", "season", "link_url", "image_url", "place", "status"] as const;
const PROFILE_UPDATABLE = ["username", "display_name", "bio"] as const;

function pickDefined<T extends object, K extends keyof T>(input: T, keys: readonly K[]): Partial<Pick<T, K>> {
  const out: Partial<Pick<T, K>> = {};
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(input, key) && input[key] !== undefined) out[key] = input[key];
  }
  return out;
}

/** Build a pick update: only keys the caller sent; explicit nulls are kept (they mean "clear it"). */
export function shapePickUpdate(input: PickUpdateInput): PickPatch {
  return pickDefined(input, PICK_UPDATABLE) as PickPatch;
}

/** Build a profile update; tier, is_admin and billing fields can never come from here. */
export function shapeProfileUpdate(input: ProfileUpdateInput): MemberPatch {
  return pickDefined(input, PROFILE_UPDATABLE) as MemberPatch;
}

/** Build a pick create. Optional fields the member left empty are omitted rather than sent as null. */
export function shapePickCreate(memberId: string, input: PickCreateInput, defaults: { season: number }): PickWrite {
  const base: PickWrite = {
    member: memberId,
    kind: input.kind,
    title: input.title,
    creator: input.creator ?? null,
    note: input.note ?? null,
    season: input.season ?? defaults.season,
    link_url: input.link_url ?? null,
    status: input.status ?? "published",
  };
  if (input.image_url) base.image_url = input.image_url;
  if (input.place) base.place = input.place;
  return base;
}
