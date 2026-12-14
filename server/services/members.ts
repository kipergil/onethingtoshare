/**
 * Member sync. The Clerk webhook (primary) and the just-in-time path on first
 * authenticated request (fallback) both call upsertFromIdentity, so they cannot drift.
 */
import { parseFeedFilters, toFeedFilters } from "../../shared/feed.js";
import { isValidUsername, slugifyUsername } from "../../shared/text.js";
import type { Me, PublicMember } from "../../shared/types.js";
import { roleOf } from "./permissions.js";
import type { MemberPatch, MemberRow, Storage } from "../storage.js";
import { conflict } from "./errors.js";

export interface IdentityProfile {
  externalId: string;
  username?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  imageUrl?: string | null;
  emailLocalPart?: string | null;
  /** The identity's primary email: prefills a new member's email once; the member owns it after that. */
  email?: string | null;
}

/** Fetches a profile from the identity provider (Clerk) for the JIT path. */
export type IdentityLookup = (externalId: string) => Promise<IdentityProfile>;

type MemberStorage = Pick<
  Storage,
  "findMemberByExternalId" | "findMemberByUsername" | "createMember" | "updateMember"
>;

export function displayNameOf(p: IdentityProfile): string | null {
  const full = [p.firstName, p.lastName].filter(Boolean).join(" ").trim();
  return full || p.username || null;
}

export async function findFreeUsername(
  storage: Pick<Storage, "findMemberByUsername">,
  hint: string,
  exceptMemberId?: string,
): Promise<string> {
  const base = slugifyUsername(hint);
  for (let i = 1; i <= 20; i++) {
    const candidate = i === 1 ? base : `${base.slice(0, 26)}-${i}`;
    const holder = await storage.findMemberByUsername(candidate);
    if (!holder || holder.id === exceptMemberId) return candidate;
  }
  return `${base.slice(0, 22)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function upsertFromIdentity(storage: MemberStorage, profile: IdentityProfile): Promise<MemberRow> {
  const existing = await storage.findMemberByExternalId(profile.externalId);
  if (existing) {
    // Only identity-owned fields sync. display_name, username, bio and is_admin belong to the member/app.
    const patch: MemberPatch = {};
    if (profile.imageUrl !== undefined && profile.imageUrl !== existing.avatar_url) patch.avatar_url = profile.imageUrl;
    if (!existing.display_name && displayNameOf(profile)) patch.display_name = displayNameOf(profile);
    return Object.keys(patch).length ? storage.updateMember(existing.id, patch) : existing;
  }
  const hint = profile.username || displayNameOf(profile) || profile.emailLocalPart || "member";
  const username = await findFreeUsername(storage, hint);
  try {
    return await storage.createMember({
      external_user_id: profile.externalId,
      username,
      display_name: displayNameOf(profile) ?? username,
      avatar_url: profile.imageUrl ?? null,
      ...(profile.email ? { email: profile.email.toLowerCase() } : {}),
    });
  } catch (err) {
    // The other sync path may have won the race; the unique external_user_id makes that safe.
    // Never retry the create — read what is there instead.
    const winner = await storage.findMemberByExternalId(profile.externalId);
    if (winner) return winner;
    throw err;
  }
}

export async function assertUsernameAvailable(storage: Pick<Storage, "findMemberByUsername">, username: string, memberId: string) {
  if (!isValidUsername(username)) throw conflict("That username isn't allowed");
  const holder = await storage.findMemberByUsername(username);
  if (holder && holder.id !== memberId) throw conflict("That username is taken");
}

export function toPublicMember(m: Pick<MemberRow, "id" | "username" | "display_name" | "avatar_url" | "bio">): PublicMember {
  const out: PublicMember = { id: m.id, username: m.username, display_name: m.display_name, avatar_url: m.avatar_url };
  if (m.bio !== undefined) out.bio = m.bio;
  return out;
}

export function toMe(m: MemberRow): Me {
  const stored = Array.isArray(m.feed_filters) ? m.feed_filters : typeof m.feed_filters === "string" && m.feed_filters ? m.feed_filters.split(",") : [];
  const me: Me = { ...toPublicMember(m), is_admin: m.is_admin === true, role: roleOf(m) ?? "member", feed_filters: toFeedFilters(parseFeedFilters(stored)) };
  if (m.email !== undefined) me.email = m.email;
  return me;
}
