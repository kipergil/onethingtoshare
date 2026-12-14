/**
 * What the viewer may do with a pick — the same rules the server enforces
 * (server/services/permissions.ts), used here only to decide what to show.
 */
import type { Me, Pick } from "@shared/types";

export const isStaffRole = (me: Me | undefined) => me?.role === "editor" || me?.role === "admin";

export function viewerCan(me: Me | undefined, pick: Pick) {
  const owner = !!me && pick.member.id === me.id;
  const edit = owner || isStaffRole(me);
  return {
    owner,
    /** Edit straight away. */
    edit,
    /** Delete: the owner or an admin. */
    remove: owner || me?.role === "admin",
    /** Suggest a change for review (signed-out visitors are sent to sign in first). */
    suggest: !edit && pick.status === "published",
    /** Ask for it to be removed, for review (whoever can't delete it themselves). */
    requestRemoval: !(owner || me?.role === "admin") && pick.status === "published",
    /** Approve or reject suggestions on it. */
    review: edit,
  };
}
