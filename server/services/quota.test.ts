import { describe, expect, it } from "vitest";
import type { MemberRow, PickCountQuery } from "../storage.js";
import { AppError } from "./errors.js";
import { createQuotaService, startOfUtcDay } from "./quota.js";

interface Held {
  id: string;
  member: string;
  kind: string;
  season: number;
  date_created: string;
}

/** An in-memory pick store that answers countPicks the way the Directus filter would. */
function store(held: Held[]) {
  return {
    countPicks: async (q: PickCountQuery) =>
      held.filter(
        (p) =>
          p.member === q.memberId &&
          (!q.kind || p.kind === q.kind) &&
          (!q.season || p.season === q.season) &&
          (!q.createdSince || p.date_created >= q.createdSince) &&
          (!q.excludeId || p.id !== q.excludeId),
      ).length,
  };
}

const NOW = new Date("2026-12-12T15:00:00Z");
const member = (tier: "free" | "plus"): MemberRow => ({
  id: "m1", external_user_id: "u1", username: "ada", display_name: null, avatar_url: null, tier, stripe_customer_id: null, is_admin: false,
});
const pick = (over: Partial<Held>): Held => ({ id: crypto.randomUUID(), member: "m1", kind: "movie", season: 2026, date_created: "2026-01-02T00:00:00Z", ...over });

async function code(p: Promise<unknown>) {
  try {
    await p;
    return "ok";
  } catch (e) {
    return e instanceof AppError ? e.code : "threw";
  }
}

describe("pick quota", () => {
  it("free members get one pick per kind per season", async () => {
    const q = createQuotaService({ storage: store([pick({})]), now: () => NOW });
    expect(await code(q.assertCanCreate(member("free"), { kind: "movie", season: 2026, status: "published" }))).toBe("quota_exceeded");
    expect(await code(q.assertCanCreate(member("free"), { kind: "book", season: 2026, status: "published" }))).toBe("ok");
    expect(await code(q.assertCanCreate(member("free"), { kind: "movie", season: 2025, status: "published" }))).toBe("ok");
  });

  it("plus members get five", async () => {
    const four = Array.from({ length: 4 }, () => pick({}));
    expect(await code(createQuotaService({ storage: store(four), now: () => NOW }).assertCanCreate(member("plus"), { kind: "movie", season: 2026, status: "published" }))).toBe("ok");
    const five = [...four, pick({})];
    expect(await code(createQuotaService({ storage: store(five), now: () => NOW }).assertCanCreate(member("plus"), { kind: "movie", season: 2026, status: "published" }))).toBe("quota_exceeded");
  });

  it("other members' picks don't count against you", async () => {
    const q = createQuotaService({ storage: store([pick({ member: "someone-else" })]), now: () => NOW });
    expect(await code(q.assertCanCreate(member("free"), { kind: "movie", season: 2026, status: "published" }))).toBe("ok");
  });

  it("drafts are a Plus feature", async () => {
    const q = createQuotaService({ storage: store([]), now: () => NOW });
    expect(await code(q.assertCanCreate(member("free"), { kind: "movie", season: 2026, status: "draft" }))).toBe("feature_locked");
    expect(await code(q.assertCanCreate(member("plus"), { kind: "movie", season: 2026, status: "draft" }))).toBe("ok");
  });

  it("caps picks created per UTC day", async () => {
    const kinds = ["movie", "series", "book", "music", "podcast", "place", "service", "activity", "other"];
    const today = [...kinds, "movie"].map((kind, i) => pick({ kind, season: 2000 + i, date_created: startOfUtcDay(NOW) }));
    const q = createQuotaService({ storage: store(today), now: () => NOW });
    expect(await code(q.assertCanCreate(member("free"), { kind: "book", season: 2024, status: "published" }))).toBe("quota_exceeded");
    const tomorrow = createQuotaService({ storage: store(today), now: () => new Date("2026-12-13T00:00:01Z") });
    expect(await code(tomorrow.assertCanCreate(member("free"), { kind: "book", season: 2024, status: "published" }))).toBe("ok");
  });

  it("editing a pick in place does not count it against itself", async () => {
    const existing = pick({});
    const q = createQuotaService({ storage: store([existing]), now: () => NOW });
    const current = { id: existing.id, kind: "movie" as const, season: 2026, status: "published" as const };
    expect(await code(q.assertCanUpdate(member("free"), current, { kind: "movie" }))).toBe("ok");
    expect(await code(q.assertCanUpdate(member("free"), current, {}))).toBe("ok");
  });

  it("moving a pick into a full slot is refused", async () => {
    const movie = pick({});
    const book = pick({ kind: "book" });
    const q = createQuotaService({ storage: store([movie, book]), now: () => NOW });
    const current = { id: movie.id, kind: "movie" as const, season: 2026, status: "published" as const };
    expect(await code(q.assertCanUpdate(member("free"), current, { kind: "book" }))).toBe("quota_exceeded");
    expect(await code(q.assertCanUpdate(member("free"), current, { status: "draft" }))).toBe("feature_locked");
  });
});
