/**
 * Permission resolution. Authorization is decided here, in front of Directus —
 * the service token can touch every row, so these rules are the real gate.
 */
import type { MemberRow, PickRow } from "../storage.js";

export type Viewer = Pick<MemberRow, "id" | "is_admin"> | null;

export function isOwner(viewer: Viewer, pick: Pick<PickRow, "member">): boolean {
  return !!viewer && pick.member?.id === viewer.id;
}

export function canViewPick(viewer: Viewer, pick: Pick<PickRow, "member" | "status">): boolean {
  if (pick.status === "published") return true;
  return isOwner(viewer, pick) || !!viewer?.is_admin;
}

export function canEditPick(viewer: Viewer, pick: Pick<PickRow, "member">): boolean {
  if (!viewer) return false;
  return isOwner(viewer, pick) || viewer.is_admin === true;
}

export const canDeletePick = canEditPick;
