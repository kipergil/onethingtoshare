/**
 * Quota enforcement. The numbers come from shared/limits.ts — the same record the
 * UI reads to show what is locked. Enforcement happens here, never in a component.
 */
import { PICK_KINDS, type PickKind, type PickStatus } from "../../shared/enums.js";
import { LIMITS, limitsFor } from "../../shared/limits.js";
import type { SeasonUsage } from "../../shared/types.js";
import type { MemberRow, Storage } from "../storage.js";
import { featureLocked, quotaExceeded } from "./errors.js";

export function startOfUtcDay(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

interface Slot {
  kind: PickKind;
  season: number;
  status: PickStatus;
}

export interface QuotaDeps {
  storage: Pick<Storage, "countPicks">;
  now?: () => Date;
}

export function createQuotaService({ storage, now = () => new Date() }: QuotaDeps) {
  async function assertSlotFree(member: MemberRow, slot: Slot, excludeId?: string) {
    const limits = limitsFor(member.tier);
    if (slot.status === "draft" && !limits.drafts) {
      throw featureLocked("Drafts are part of Plus. Publish it, or upgrade to keep drafts.");
    }
    const held = await storage.countPicks({ memberId: member.id, kind: slot.kind, season: slot.season, excludeId });
    if (held >= limits.picksPerKindPerSeason) {
      const upgrade = member.tier === "free" ? ` Plus allows ${LIMITS.plus.picksPerKindPerSeason}.` : "";
      throw quotaExceeded(
        limits.picksPerKindPerSeason === 1
          ? `You've already shared your one ${slot.kind} for ${slot.season}. Edit it, or replace it.${upgrade}`
          : `You've shared ${held} of ${limits.picksPerKindPerSeason} picks for ${slot.kind} in ${slot.season}.${upgrade}`,
        { kind: slot.kind, season: slot.season, held, limit: limits.picksPerKindPerSeason },
      );
    }
  }

  return {
    /** Before creating a pick: kind/season slot, draft feature, and the daily cap. */
    async assertCanCreate(member: MemberRow, slot: Slot) {
      const limits = limitsFor(member.tier);
      await assertSlotFree(member, slot);
      const today = await storage.countPicks({ memberId: member.id, createdSince: startOfUtcDay(now()) });
      if (today >= limits.picksPerDay) {
        throw quotaExceeded(`You've added ${today} picks today — that's the daily limit. Try again tomorrow.`, {
          createdToday: today,
          limit: limits.picksPerDay,
        });
      }
    },

    /** Before updating: only re-checks what the update actually changes. */
    async assertCanUpdate(member: MemberRow, current: Slot & { id: string }, next: Partial<Slot>) {
      const target: Slot = {
        kind: next.kind ?? current.kind,
        season: next.season ?? current.season,
        status: next.status ?? current.status,
      };
      const slotChanged = target.kind !== current.kind || target.season !== current.season;
      const becameDraft = target.status === "draft" && current.status !== "draft";
      if (becameDraft && !limitsFor(member.tier).drafts) {
        throw featureLocked("Drafts are part of Plus. Publish it, or upgrade to keep drafts.");
      }
      if (slotChanged) await assertSlotFree({ ...member }, { ...target, status: "published" }, current.id);
    },

    async usage(member: MemberRow, season: number): Promise<SeasonUsage> {
      const byKind: SeasonUsage["byKind"] = {};
      const counts = await Promise.all(
        PICK_KINDS.map((kind) => storage.countPicks({ memberId: member.id, kind, season })),
      );
      PICK_KINDS.forEach((kind, i) => {
        if (counts[i] > 0) byKind[kind] = counts[i];
      });
      const createdToday = await storage.countPicks({ memberId: member.id, createdSince: startOfUtcDay(now()) });
      return { season, byKind, createdToday };
    },
  };
}
export type QuotaService = ReturnType<typeof createQuotaService>;
