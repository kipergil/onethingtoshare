/**
 * Permission resolution. Authorization is decided here, in front of Directus —
 * the service token can touch every row, so these rules are the real gate.
 *
 * Roles: a member, an editor or an admin (is_admin counts as admin).
 *  - Anyone signed in edits and deletes their own picks.
 *  - Editors and admins may edit anyone's pick directly; only admins delete other people's.
 *  - Everyone else suggests a change, which the pick's owner, an editor or an admin approves.
 *  - Only admins assign roles.
 */
import { isMemberRole, type MemberRole } from "../../shared/enums.js";
import type { MemberRow, PickRow } from "../storage.js";

export type Viewer = (Pick<MemberRow, "id" | "is_admin"> & Partial<Pick<MemberRow, "role">>) | null;

export function roleOf(viewer: Viewer): MemberRole | null {
  if (!viewer) return null;
  if (viewer.is_admin === true) return "admin";
  return isMemberRole(viewer.role) ? viewer.role : "member";
}

export const isAdmin = (viewer: Viewer) => roleOf(viewer) === "admin";

/** Editors and admins: they review suggested changes on anyone's picks. */
export const isStaff = (viewer: Viewer) => roleOf(viewer) === "editor" || roleOf(viewer) === "admin";

export function isOwner(viewer: Viewer, pick: Pick<PickRow, "member">): boolean {
  return !!viewer && pick.member?.id === viewer.id;
}

export function canViewPick(viewer: Viewer, pick: Pick<PickRow, "member" | "status">): boolean {
  if (pick.status === "published") return true;
  return isOwner(viewer, pick) || isAdmin(viewer);
}

/** Change a pick straight away (no review). */
export function canEditPick(viewer: Viewer, pick: Pick<PickRow, "member">): boolean {
  if (!viewer) return false;
  return isOwner(viewer, pick) || isStaff(viewer);
}

export function canDeletePick(viewer: Viewer, pick: Pick<PickRow, "member">): boolean {
  if (!viewer) return false;
  return isOwner(viewer, pick) || isAdmin(viewer);
}

/** Suggest a change for review: a signed-in member who can't edit it directly, on a published pick. */
export function canSuggestChange(viewer: Viewer, pick: Pick<PickRow, "member" | "status">): boolean {
  return !!viewer && pick.status === "published" && !canEditPick(viewer, pick);
}

/** Ask for removal: a signed-in member who can't delete it themselves, on a published pick. */
export function canRequestRemoval(viewer: Viewer, pick: Pick<PickRow, "member" | "status">): boolean {
  return !!viewer && pick.status === "published" && !canDeletePick(viewer, pick);
}

/** Approve or reject a suggestion: the pick's owner, an editor or an admin — never the person who suggested it. */
export function canReviewChange(viewer: Viewer, request: { member: { id: string } | null; owner: { id: string } | null }): boolean {
  if (!viewer) return false;
  if (request.member?.id === viewer.id) return false;
  return request.owner?.id === viewer.id || isStaff(viewer);
}
