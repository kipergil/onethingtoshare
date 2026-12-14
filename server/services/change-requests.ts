/**
 * Suggested changes and removal requests. Someone who can't edit a pick directly (permissions.ts)
 * suggests new values, and someone who can't delete it asks for it to be removed, with a reason.
 * The pick's owner, an editor or an admin approves (the change is applied as an ordinary edit, or
 * the pick is deleted) or rejects it. Admins also assign the editor and admin roles.
 *
 * While the migration that adds the collection is pending, lists say `available: false` and
 * writes answer 503 instead of failing inside Directus.
 */
import { SUGGESTABLE_FIELDS, type SuggestableField } from "../../shared/enums.js";
import { pickUpdateSchema, type ChangeRequestCreateInput, type ChangeReviewInput, type RemovalRequestInput } from "../../shared/schemas.js";
import type { ChangeRequest, ChangeRequestList, FieldChange, StaffMember } from "../../shared/types.js";
import { COLLECTIONS, type ChangeRequestRow, type MemberRow, type PickRow, type Storage } from "../storage.js";
import { badRequest, conflict, forbidden, notFound, unavailable } from "./errors.js";
import { canDeletePick, canEditPick, canRequestRemoval, canReviewChange, canSuggestChange, canViewPick, isAdmin, isStaff, roleOf, type Viewer } from "./permissions.js";
import { assertCategoriesOf, closePendingRequests, storedCategories, type PickService } from "./picks.js";

export const CHANGE_PAGE_SIZE = 20;

/** A pick field's value in one comparable shape (tags as a list, empty as null). */
function valueOf(pick: Pick<PickRow, SuggestableField>, field: SuggestableField): unknown {
  if (field === "categories") return storedCategories(pick.categories);
  return pick[field] ?? null;
}

function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v) => b.includes(v));
  return (a ?? null) === (b ?? null);
}

/** Only the fields whose suggested value differs from the pick's. */
export function diffSuggestion(current: Pick<PickRow, SuggestableField>, changes: Record<string, unknown>) {
  const after: Record<string, unknown> = {};
  const before: Record<string, unknown> = {};
  for (const field of SUGGESTABLE_FIELDS) {
    if (!(field in changes) || changes[field] === undefined) continue;
    const next = field === "categories" ? (changes[field] as string[] | null) ?? [] : changes[field] ?? null;
    const was = valueOf(current, field);
    if (same(next, was)) continue;
    after[field] = next;
    before[field] = was;
  }
  return { after, before };
}

export function toChangeRequestDto(row: ChangeRequestRow, viewer: Viewer, current: PickRow | undefined): ChangeRequest {
  const changes: FieldChange[] = SUGGESTABLE_FIELDS.filter((f) => row.changes && f in row.changes).map((field) => ({
    field,
    before: row.before?.[field] ?? null,
    after: row.changes[field] ?? null,
    now: current ? valueOf(current, field) : null,
  }));
  return {
    id: row.id,
    type: row.type === "removal" ? "removal" : "edit",
    pick: row.pick ? { id: row.pick.id, title: row.pick.title, kind: row.pick.kind } : null,
    pick_title: row.pick?.title ?? row.pick_title ?? null,
    member: { id: row.member?.id ?? "", username: row.member?.username ?? "someone" },
    owner: row.owner ? { id: row.owner.id, username: row.owner.username } : null,
    changes,
    message: row.message ?? null,
    status: row.status,
    reviewer: row.reviewer ? { id: row.reviewer.id, username: row.reviewer.username } : null,
    review_note: row.review_note ?? null,
    date_reviewed: row.date_reviewed ?? null,
    date_created: row.date_created,
    can_review: row.status === "pending" && canReviewChange(viewer, row),
  };
}

export function toStaffMember(m: MemberRow): StaffMember {
  return {
    id: m.id,
    username: m.username,
    display_name: m.display_name ?? null,
    avatar_url: m.avatar_url ?? null,
    role: roleOf(m) ?? "member",
    locked: m.is_admin === true,
  };
}

export function createChangeRequestService(storage: Storage, picks: PickService) {
  const available = () => storage.hasCollection(COLLECTIONS.changeRequests);

  async function withCurrent(rows: ChangeRequestRow[], viewer: Viewer): Promise<ChangeRequest[]> {
    const ids = [...new Set(rows.map((r) => r.pick?.id).filter((id): id is string => !!id))];
    const current = ids.length ? await storage.listPicks({ ids, limit: ids.length }) : [];
    const byId = new Map(current.map((p) => [p.id, p]));
    return rows.map((r) => toChangeRequestDto(r, viewer, r.pick ? byId.get(r.pick.id) : undefined));
  }

  return {
    async create(member: MemberRow, pickId: string, input: ChangeRequestCreateInput): Promise<ChangeRequest> {
      if (!(await available())) throw unavailable("Suggesting changes isn't available yet — try again shortly");
      const pick = await storage.getPick(pickId);
      if (!pick || !canViewPick(member, pick)) throw notFound("Thing not found");
      if (!canSuggestChange(member, pick)) {
        if (canEditPick(member, pick)) throw badRequest("You can edit this directly");
        throw forbidden("Only shared things take suggestions");
      }
      const { after, before } = diffSuggestion(pick, input.changes as Record<string, unknown>);
      if (!Object.keys(after).length) throw badRequest("Nothing changed — edit a field to suggest a change");
      // Tags must belong to the kind the pick would have once the change is applied.
      if (after.categories) after.categories = assertCategoriesOf((after.kind as PickRow["kind"]) ?? pick.kind, after.categories as string[]);
      // Never retried (a create may insert and then fail on its response).
      const row = await storage.createChangeRequest({
        type: "edit",
        pick_title: pick.title,
        pick: pick.id,
        member: member.id,
        owner: pick.member.id,
        changes: after,
        before,
        message: input.message ?? null,
        status: "pending",
      });
      return toChangeRequestDto(row, member, pick);
    },

    async requestRemoval(member: MemberRow, pickId: string, input: RemovalRequestInput): Promise<ChangeRequest> {
      if (!(await available()) || (await storage.pendingMigration()).includes(`${COLLECTIONS.changeRequests}.type`)) {
        throw unavailable("Removal requests aren't available yet — try again shortly");
      }
      const pick = await storage.getPick(pickId);
      if (!pick || !canViewPick(member, pick)) throw notFound("Thing not found");
      if (!canRequestRemoval(member, pick)) {
        if (canDeletePick(member, pick)) throw badRequest("You can delete this yourself");
        throw forbidden("Only shared things can be reported for removal");
      }
      const open = await storage.listChangeRequests({ pickId: pick.id, memberId: member.id, status: "pending", limit: 50 });
      if (open.some((r) => r.type === "removal")) throw conflict("You've already asked for this to be removed — it's waiting for review");
      // Never retried (a create may insert and then fail on its response).
      const row = await storage.createChangeRequest({
        type: "removal",
        pick_title: pick.title,
        pick: pick.id,
        member: member.id,
        owner: pick.member.id,
        changes: {},
        before: {},
        message: input.message,
        status: "pending",
      });
      return toChangeRequestDto(row, member, pick);
    },

    async list(viewer: MemberRow, scope: "review" | "mine", status: ChangeRequest["status"], page: number, pickId?: string): Promise<ChangeRequestList> {
      if (!(await available())) return { available: false, requests: [], page, hasMore: false, total: 0 };
      // Editors and admins review everyone's; a member reviews the suggestions on their own picks.
      const q =
        scope === "mine"
          ? { status, memberId: viewer.id, pickId }
          : { status, pickId, ...(isStaff(viewer) ? {} : { ownerId: viewer.id }) };
      const [rows, total] = await Promise.all([
        storage.listChangeRequests({ ...q, limit: CHANGE_PAGE_SIZE + 1, offset: (page - 1) * CHANGE_PAGE_SIZE }),
        storage.countChangeRequests(q),
      ]);
      return { available: true, requests: await withCurrent(rows.slice(0, CHANGE_PAGE_SIZE), viewer), page, hasMore: rows.length > CHANGE_PAGE_SIZE, total };
    },

    async review(viewer: MemberRow, id: string, input: ChangeReviewInput): Promise<ChangeRequest> {
      if (!(await available())) throw unavailable("Reviewing changes isn't available yet — try again shortly");
      const row = await storage.getChangeRequest(id);
      if (!row) throw notFound("Suggestion not found");
      if (!canReviewChange(viewer, row)) {
        throw forbidden(row.member?.id === viewer.id ? "Someone else has to review your suggestion" : "Only the owner, an editor or an admin can review this");
      }
      if (row.status !== "pending") throw conflict(`Already ${row.status}`);
      let current: PickRow | undefined;
      if (input.decision === "approve" && row.type === "removal") {
        const pick = row.pick ? await storage.getPick(row.pick.id) : null;
        if (!pick) throw notFound("The thing is already gone");
        // Its open requests are settled first; this one is then saved as approved below, and
        // survives the delete (its link to the pick is cleared, its title kept).
        await closePendingRequests(storage, pick.id, viewer.id, "The item was removed");
        await picks.removeApproved(pick);
      } else if (input.decision === "approve") {
        const pick = row.pick ? await storage.getPick(row.pick.id) : null;
        if (!pick) throw notFound("The thing is gone");
        // Re-validated as an edit: the rules an owner's own edit follows apply here too.
        const parsed = pickUpdateSchema.safeParse(row.changes);
        if (!parsed.success) throw badRequest("This suggestion no longer fits the thing — reject it instead");
        await picks.applyApprovedChange(pick, parsed.data);
        current = (await storage.getPick(pick.id)) ?? undefined;
      }
      const saved = await storage.updateChangeRequest(id, {
        status: input.decision === "approve" ? "approved" : "rejected",
        reviewer: viewer.id,
        review_note: input.note ?? null,
        date_reviewed: new Date().toISOString(),
      });
      return toChangeRequestDto(saved, viewer, current);
    },

    async listMembers(viewer: MemberRow, text?: string, staffOnly = false): Promise<StaffMember[]> {
      if (!isAdmin(viewer)) throw forbidden("Only admins manage roles");
      const rows = await storage.listMembers({ text, staffOnly, limit: 30 });
      return rows.map(toStaffMember);
    },

    async setRole(viewer: MemberRow, memberId: string, role: StaffMember["role"]): Promise<StaffMember> {
      if (!isAdmin(viewer)) throw forbidden("Only admins manage roles");
      if ((await storage.pendingMigration()).includes("otts_members.role")) throw unavailable("Roles aren't available yet — try again shortly");
      const target = await storage.findMemberById(memberId);
      if (!target) throw notFound("No such member");
      if (target.is_admin === true) throw badRequest("This admin is set in Directus (is_admin) and can't be changed here");
      if (target.id === viewer.id && role !== "admin") throw badRequest("You can't remove your own admin role — ask another admin");
      return toStaffMember(await storage.updateMember(target.id, { role }));
    },
  };
}
export type ChangeRequestService = ReturnType<typeof createChangeRequestService>;
