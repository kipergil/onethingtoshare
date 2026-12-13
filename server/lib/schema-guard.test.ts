import { describe, expect, it } from "vitest";
import { PROBE_TTL_MS, SchemaGuard } from "./schema-guard.js";

/**
 * A miniature Directus: a set of known fields per collection. Like the real one it
 * fails the whole request on any unknown field. Every call records a COPY of the
 * field list — a live reference would show the final list for every call and hide
 * whether the first attempt really asked for the missing field.
 */
function miniDirectus(known: Record<string, string[]>) {
  const calls: Array<{ collection: string; fields: string[]; payload?: Record<string, unknown> }> = [];
  const probes: string[] = [];
  const rows: Record<string, unknown>[] = [];
  const check = (collection: string, names: string[]) => {
    const bad = names.find((f) => !known[collection].includes(f.split(".")[0]));
    if (bad) throw { errors: [{ message: `field ${bad}`, extensions: { code: "FORBIDDEN" } }], response: { status: 403 } };
  };
  return {
    calls,
    probes,
    rows,
    known,
    probe: async (collection: string, field: string) => {
      probes.push(`${collection}.${field}`);
      return (known[collection] ?? []).includes(field);
    },
    read: (collection: string) => async (fields: string[]) => {
      calls.push({ collection, fields: [...fields] });
      check(collection, fields);
      return fields;
    },
    /** Inserts, THEN validates the projection — exactly like Directus. */
    create: (collection: string) => async (fields: string[], payload: Record<string, unknown>) => {
      calls.push({ collection, fields: [...fields], payload: { ...payload } });
      check(collection, Object.keys(payload));
      rows.push({ ...payload });
      check(collection, fields);
      return payload;
    },
  };
}

const OPTIONAL = { otts_picks: ["place", "image_url"] };

describe("SchemaGuard.run (reads and updates)", () => {
  it("prunes optional fields the schema lacks and retries exactly once", async () => {
    const d = miniDirectus({ otts_picks: ["id", "title", "image_url"] });
    const guard = new SchemaGuard({ probe: d.probe, optionalFields: OPTIONAL, optionalCollections: [] });
    const fields = ["id", "title", "place", "image_url"];

    const result = await guard.run("otts_picks", fields, d.read("otts_picks"));

    expect(result).toEqual(["id", "title", "image_url"]);
    expect(d.calls.map((c) => c.fields)).toEqual([
      ["id", "title", "place", "image_url"],
      ["id", "title", "image_url"],
    ]);
    expect(fields).toEqual(["id", "title", "image_url"]); // pruned in place
  });

  it("does not retry when the failure has nothing to do with optional fields", async () => {
    const d = miniDirectus({ otts_picks: ["id"] });
    const guard = new SchemaGuard({ probe: d.probe, optionalFields: OPTIONAL, optionalCollections: [] });
    await expect(guard.run("otts_picks", ["id", "bogus"], d.read("otts_picks"))).rejects.toBeTruthy();
    expect(d.calls).toHaveLength(1);
    expect(d.probes).toHaveLength(0);
  });

  it("rethrows when every optional field exists (the failure is real)", async () => {
    const d = miniDirectus({ otts_picks: ["id", "place", "image_url"] });
    const guard = new SchemaGuard({ probe: d.probe, optionalFields: OPTIONAL, optionalCollections: [] });
    await expect(guard.run("otts_picks", ["id", "place", "bogus"], d.read("otts_picks"))).rejects.toBeTruthy();
    expect(d.calls).toHaveLength(1);
  });

  it("also strips missing fields from an update payload before the retry", async () => {
    const d = miniDirectus({ otts_picks: ["id", "title"] });
    const guard = new SchemaGuard({ probe: d.probe, optionalFields: OPTIONAL, optionalCollections: [] });
    const payload: Record<string, unknown> = { title: "New", place: "Paris" };
    const sent: Array<Record<string, unknown>> = [];
    await guard.run(
      "otts_picks",
      ["id", "title"],
      async (fields) => {
        sent.push({ ...payload });
        if ("place" in payload) throw { errors: [{ extensions: { code: "FORBIDDEN" } }] };
        return fields;
      },
      payload,
    );
    expect(sent).toEqual([{ title: "New", place: "Paris" }, { title: "New" }]);
  });

  it("uses the cached probe on later calls instead of failing first", async () => {
    const d = miniDirectus({ otts_picks: ["id"] });
    const guard = new SchemaGuard({ probe: d.probe, optionalFields: OPTIONAL, optionalCollections: [] });
    await guard.run("otts_picks", ["id", "place"], d.read("otts_picks"));
    d.calls.length = 0;
    await guard.run("otts_picks", ["id", "place"], d.read("otts_picks"));
    expect(d.calls.map((c) => c.fields)).toEqual([["id"]]);
  });
});

describe("SchemaGuard.create", () => {
  it("settles the schema BEFORE sending, so the create is sent once and never duplicated", async () => {
    const d = miniDirectus({ otts_picks: ["id", "title"] });
    const guard = new SchemaGuard({ probe: d.probe, optionalFields: OPTIONAL, optionalCollections: [] });

    await guard.create("otts_picks", ["id", "title", "place"], { title: "Dune", place: "Arrakis" }, d.create("otts_picks"));

    expect(d.calls).toEqual([{ collection: "otts_picks", fields: ["id", "title"], payload: { title: "Dune" } }]);
    expect(d.rows).toHaveLength(1);
  });

  it("never retries a create that fails", async () => {
    const d = miniDirectus({ otts_picks: ["id", "title", "place", "image_url"] });
    const guard = new SchemaGuard({ probe: d.probe, optionalFields: OPTIONAL, optionalCollections: [] });
    // projection asks for an unknown non-optional field: the row is inserted, then the response fails
    await expect(guard.create("otts_picks", ["id", "nope"], { title: "Dune" }, d.create("otts_picks"))).rejects.toBeTruthy();
    expect(d.calls).toHaveLength(1);
    expect(d.rows).toHaveLength(1);
  });
});

describe("probe cache", () => {
  it("expires, so a long-lived process notices the migration landing", async () => {
    let now = 1_000;
    const d = miniDirectus({ otts_picks: ["id"] });
    const guard = new SchemaGuard({ probe: d.probe, optionalFields: OPTIONAL, optionalCollections: [], now: () => now });

    expect(await guard.pendingMigration()).toEqual(["otts_picks.image_url", "otts_picks.place"]);
    d.known.otts_picks.push("place", "image_url"); // schema:apply lands

    now += PROBE_TTL_MS - 1;
    expect(await guard.pendingMigration()).toHaveLength(2); // still cached
    now += 2;
    expect(await guard.pendingMigration()).toEqual([]);
  });

  it("probes once per TTL, not once per request", async () => {
    const d = miniDirectus({ otts_picks: ["id", "place", "image_url"] });
    const guard = new SchemaGuard({ probe: d.probe, optionalFields: OPTIONAL, optionalCollections: [] });
    for (let i = 0; i < 5; i++) await guard.create("otts_picks", ["id"], { title: "x" }, async () => ({}));
    expect(d.probes).toHaveLength(2);
  });
});

describe("optional collections", () => {
  it("reports a missing collection, caches the answer, and notices it landing after the TTL", async () => {
    let now = 1_000;
    const d = miniDirectus({ otts_picks: ["id"] });
    const guard = new SchemaGuard({ probe: d.probe, optionalFields: {}, optionalCollections: ["otts_likes"], now: () => now });

    expect(await guard.hasCollection("otts_likes")).toBe(false);
    expect(await guard.pendingMigration()).toEqual(["otts_likes"]);
    expect(await guard.hasCollection("otts_picks")).toBe(true); // not optional: never probed
    expect(d.probes).toEqual(["otts_likes.id"]);

    d.known.otts_likes = ["id"]; // schema:apply lands
    now += PROBE_TTL_MS - 1;
    expect(await guard.hasCollection("otts_likes")).toBe(false);
    now += 2;
    expect(await guard.hasCollection("otts_likes")).toBe(true);
    expect(await guard.pendingMigration()).toEqual([]);
  });
});
