import type { PickKind } from "../../shared/enums.js";
import { currentSeason, type PickCreateInput, type PickUpdateInput } from "../../shared/schemas.js";
import type { Pick as PickDto } from "../../shared/types.js";
import type { MemberRow, PickRow, Storage } from "../storage.js";
import { forbidden, notFound } from "./errors.js";
import { shapePickCreate, shapePickUpdate } from "./payload.js";
import { canEditPick, canViewPick, type Viewer } from "./permissions.js";
import type { QuotaService } from "./quota.js";

export const FEED_PAGE_SIZE = 24;

export function toPickDto(row: PickRow): PickDto {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    creator: row.creator ?? null,
    note: row.note ?? null,
    season: row.season,
    link_url: row.link_url ?? null,
    ...(row.image_url !== undefined ? { image_url: row.image_url } : {}),
    ...(row.place !== undefined ? { place: row.place } : {}),
    status: row.status,
    date_created: row.date_created,
    date_updated: row.date_updated ?? null,
    member: {
      id: row.member.id,
      username: row.member.username,
      display_name: row.member.display_name ?? null,
      avatar_url: row.member.avatar_url ?? null,
    },
  };
}

export function createPickService(storage: Storage, quota: QuotaService) {
  async function loadEditable(viewer: Viewer, id: string): Promise<PickRow> {
    const pick = await storage.getPick(id);
    if (!pick || !canViewPick(viewer, pick)) throw notFound("Pick not found");
    if (!canEditPick(viewer, pick)) throw forbidden("Only the person who shared this can change it");
    return pick;
  }

  return {
    async feed(kind: PickKind | undefined, page: number) {
      const rows = await storage.listPicks({
        kind,
        status: "published",
        limit: FEED_PAGE_SIZE + 1,
        offset: (page - 1) * FEED_PAGE_SIZE,
      });
      return { picks: rows.slice(0, FEED_PAGE_SIZE).map(toPickDto), page, hasMore: rows.length > FEED_PAGE_SIZE };
    },

    async byMember(member: MemberRow, viewer: Viewer) {
      const own = viewer?.id === member.id;
      const rows = await storage.listPicks({ memberId: member.id, status: own ? undefined : "published", limit: 200 });
      return rows.map(toPickDto);
    },

    async get(viewer: Viewer, id: string) {
      const pick = await storage.getPick(id);
      if (!pick || !canViewPick(viewer, pick)) throw notFound("Pick not found");
      return toPickDto(pick);
    },

    async create(member: MemberRow, input: PickCreateInput) {
      const data = shapePickCreate(member.id, input, { season: currentSeason() });
      await quota.assertCanCreate(member, { kind: data.kind, season: data.season, status: data.status });
      return toPickDto(await storage.createPick(data));
    },

    async update(member: MemberRow, id: string, input: PickUpdateInput) {
      const current = await loadEditable(member, id);
      const patch = shapePickUpdate(input);
      if (Object.keys(patch).length === 0) return toPickDto(current);
      // Admins editing someone else's pick are not bound by that member's quota.
      if (current.member.id === member.id) {
        await quota.assertCanUpdate(member, current, { kind: patch.kind, season: patch.season, status: patch.status });
      }
      return toPickDto(await storage.updatePick(id, patch));
    },

    async remove(member: MemberRow, id: string) {
      await loadEditable(member, id);
      await storage.deletePick(id);
    },
  };
}
export type PickService = ReturnType<typeof createPickService>;
