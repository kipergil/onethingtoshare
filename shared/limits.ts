import type { Tier } from "./enums.js";

/**
 * Enforcement numbers. The quota service reads these to allow or refuse;
 * the UI reads the same record to decide what to show as locked.
 * Marketing copy lives in pricing.ts and is cross-checked against this file.
 */
export interface TierLimits {
  /** How many picks a member may hold for one kind within one season (year). */
  picksPerKindPerSeason: number;
  /** How many picks a member may create in one UTC day. */
  picksPerDay: number;
  /** Whether a member may keep unpublished drafts. */
  drafts: boolean;
}

export const LIMITS: Record<Tier, TierLimits> = {
  free: { picksPerKindPerSeason: 1, picksPerDay: 10, drafts: false },
  plus: { picksPerKindPerSeason: 5, picksPerDay: 50, drafts: true },
};

export function limitsFor(tier: Tier | null | undefined): TierLimits {
  return LIMITS[tier ?? "free"] ?? LIMITS.free;
}
