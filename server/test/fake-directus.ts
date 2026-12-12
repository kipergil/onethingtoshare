/**
 * A fake Directus that speaks the real REST wire format over HTTP, so the real
 * @directus/sdk and the real storage layer run against it. It mirrors the
 * behaviours that matter:
 *  - an unknown field in `fields`, `filter` or a payload fails the WHOLE request (403 FORBIDDEN);
 *  - a create INSERTS first and validates the response projection after, so a
 *    retried create would duplicate the row;
 *  - a filter on a field absent from the payload passes (we only filter stored rows here);
 *  - every request's field list is recorded as a COPY.
 */
import http from "node:http";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";

export interface FakeCollection {
  fields: string[];
  /** m2o relations: field -> related collection */
  relations?: Record<string, string>;
  /** fields that must be unique */
  unique?: string[];
  rows: Array<Record<string, unknown>>;
}

export type FakeSchema = Record<string, FakeCollection>;

export interface RecordedRequest {
  method: string;
  collection: string;
  id?: string;
  fields: string[];
  status: number;
}

const PICK_FIELDS_V1 = ["id", "member", "kind", "title", "creator", "note", "season", "link_url", "status", "date_created", "date_updated"];
const MEMBER_FIELDS_V1 = ["id", "external_user_id", "username", "display_name", "avatar_url", "tier", "stripe_customer_id", "is_admin", "date_created", "date_updated"];

/** The schema as it was BEFORE the latest migration: no picks.place / picks.image_url / members.bio. */
export function oldSchema(): FakeSchema {
  return {
    otts_members: { fields: [...MEMBER_FIELDS_V1], unique: ["external_user_id", "username"], rows: [] },
    otts_picks: { fields: [...PICK_FIELDS_V1], relations: { member: "otts_members" }, rows: [] },
  };
}

/** The current schema, matching directus/src/schema/definitions.ts. */
export function currentSchema(): FakeSchema {
  const s = oldSchema();
  s.otts_members.fields.push("bio");
  s.otts_picks.fields.push("image_url", "place");
  return s;
}

const forbidden = (field: string, collection: string) => ({
  status: 403,
  body: {
    errors: [
      {
        message: `You don't have permission to access field "${field}" in collection "${collection}" or it does not exist.`,
        extensions: { reason: "forbidden", code: "FORBIDDEN" },
      },
    ],
  },
});

function matches(row: Record<string, unknown>, filter: unknown): boolean {
  if (!filter || typeof filter !== "object") return true;
  const f = filter as Record<string, unknown>;
  if (Array.isArray(f._and)) return f._and.every((p) => matches(row, p));
  if (Array.isArray(f._or)) return f._or.some((p) => matches(row, p));
  return Object.entries(f).every(([field, cond]) => {
    const v = row[field];
    const ops = cond as Record<string, unknown>;
    return Object.entries(ops).every(([op, arg]) => {
      switch (op) {
        case "_eq": return v === arg || (v != null && arg != null && String(v) === String(arg));
        case "_neq": return String(v) !== String(arg);
        case "_gte": return v != null && String(v) >= String(arg);
        case "_in": return (arg as unknown[]).includes(v);
        case "_nnull": return v != null;
        default: throw new Error(`fake directus: unsupported operator ${op}`);
      }
    });
  });
}

function filterFields(filter: unknown, out: string[] = []): string[] {
  if (!filter || typeof filter !== "object") return out;
  for (const [k, v] of Object.entries(filter as Record<string, unknown>)) {
    if (k === "_and" || k === "_or") (v as unknown[]).forEach((p) => filterFields(p, out));
    else out.push(k);
  }
  return out;
}

export async function startFakeDirectus(schema: FakeSchema, opts: { token?: string } = {}) {
  const token = opts.token ?? "fake-service-token";
  const requests: RecordedRequest[] = [];

  function unknownField(collection: string, fields: string[]): string | null {
    const col = schema[collection];
    for (const f of fields) {
      const [root, child] = f.split(".");
      if (root === "*") continue;
      if (!col.fields.includes(root)) return root;
      if (child) {
        const rel = col.relations?.[root];
        if (!rel || (child !== "*" && !schema[rel].fields.includes(child))) return f;
      }
    }
    return null;
  }

  function project(collection: string, row: Record<string, unknown>, fields: string[]) {
    const col = schema[collection];
    const out: Record<string, unknown> = {};
    const list = fields.length ? fields : col.fields;
    for (const f of list) {
      const [root, child] = f.split(".");
      if (child) {
        const rel = col.relations![root];
        const target = schema[rel].rows.find((r) => r.id === row[root]);
        const nested = (out[root] as Record<string, unknown>) ?? {};
        nested[child] = target ? target[child] ?? null : null;
        out[root] = target ? nested : null;
      } else {
        out[root] = row[root] ?? null;
      }
    }
    return out;
  }

  function handle(method: string, url: URL, body: unknown): { status: number; body?: unknown } {
    const m = /^\/items\/([^/]+)(?:\/([^/]+))?$/.exec(url.pathname);
    if (!m || !schema[m[1]]) return { status: 404, body: { errors: [{ message: "Route doesn't exist", extensions: { code: "ROUTE_NOT_FOUND" } }] } };
    const collection = m[1];
    const id = m[2];
    const col = schema[collection];
    const fields = (url.searchParams.get("fields") ?? "").split(",").filter(Boolean);
    const filter = url.searchParams.get("filter") ? JSON.parse(url.searchParams.get("filter")!) : undefined;

    if (method === "GET") {
      const bad = unknownField(collection, [...fields, ...filterFields(filter)]);
      if (bad) return forbidden(bad, collection);
      if (id) {
        const row = col.rows.find((r) => r.id === id);
        if (!row) return forbidden("id", collection); // Directus answers 403 for a missing item
        return { status: 200, body: { data: project(collection, row, fields) } };
      }
      let rows = col.rows.filter((r) => matches(r, filter));
      const sort = url.searchParams.get("sort");
      if (sort) {
        const desc = sort.startsWith("-");
        const key = sort.replace(/^-/, "");
        rows = [...rows].sort((a, b) => (String(a[key]) < String(b[key]) ? -1 : 1) * (desc ? -1 : 1));
      }
      const offset = Number(url.searchParams.get("offset") ?? 0);
      const limit = Number(url.searchParams.get("limit") ?? 100);
      rows = rows.slice(offset, limit === -1 ? undefined : offset + limit);
      return { status: 200, body: { data: rows.map((r) => project(collection, r, fields)) } };
    }

    if (method === "POST") {
      const payload = body as Record<string, unknown>;
      const badPayload = unknownField(collection, Object.keys(payload));
      if (badPayload) return forbidden(badPayload, collection);
      for (const u of col.unique ?? []) {
        if (payload[u] != null && col.rows.some((r) => r[u] === payload[u])) {
          return { status: 400, body: { errors: [{ message: `Value for field "${u}" has to be unique.`, extensions: { code: "RECORD_NOT_UNIQUE" } }] } };
        }
      }
      const now = new Date().toISOString();
      const row: Record<string, unknown> = { tier: collection === "otts_members" ? "free" : undefined, is_admin: collection === "otts_members" ? false : undefined, ...payload, id: randomUUID(), date_created: now, date_updated: null };
      col.rows.push(row); // INSERT happens before the projection is validated — like Directus
      const badProjection = unknownField(collection, fields);
      if (badProjection) return forbidden(badProjection, collection);
      return { status: 200, body: { data: project(collection, row, fields) } };
    }

    if (method === "PATCH" && id) {
      const payload = body as Record<string, unknown>;
      const bad = unknownField(collection, [...Object.keys(payload), ...fields]);
      if (bad) return forbidden(bad, collection);
      const row = col.rows.find((r) => r.id === id);
      if (!row) return forbidden("id", collection);
      Object.assign(row, payload, { date_updated: new Date().toISOString() });
      return { status: 200, body: { data: project(collection, row, fields) } };
    }

    if (method === "DELETE" && id) {
      const i = col.rows.findIndex((r) => r.id === id);
      if (i === -1) return forbidden("id", collection);
      col.rows.splice(i, 1);
      return { status: 204 };
    }
    return { status: 405, body: { errors: [{ message: "Method not allowed" }] } };
  }

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const url = new URL(req.url ?? "/", "http://fake");
      if (req.headers.authorization !== `Bearer ${token}`) {
        res.writeHead(401, { "content-type": "application/json" });
        return res.end(JSON.stringify({ errors: [{ message: "Invalid token", extensions: { code: "INVALID_CREDENTIALS" } }] }));
      }
      const raw = Buffer.concat(chunks).toString("utf8");
      let result: { status: number; body?: unknown };
      try {
        result = handle(req.method ?? "GET", url, raw ? JSON.parse(raw) : undefined);
      } catch (err) {
        result = { status: 500, body: { errors: [{ message: String(err) }] } };
      }
      const m = /^\/items\/([^/]+)(?:\/([^/]+))?$/.exec(url.pathname);
      requests.push({
        method: req.method ?? "GET",
        collection: m?.[1] ?? url.pathname,
        id: m?.[2],
        fields: (url.searchParams.get("fields") ?? "").split(",").filter(Boolean),
        status: result.status,
      });
      if (result.body === undefined) {
        res.writeHead(result.status);
        return res.end();
      }
      res.writeHead(result.status, { "content-type": "application/json" });
      res.end(JSON.stringify(result.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    token,
    schema,
    requests,
    /** Simulate `schema:apply` landing while the app is running. */
    migrate(collection: string, field: string) {
      if (!schema[collection].fields.includes(field)) schema[collection].fields.push(field);
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
export type FakeDirectus = Awaited<ReturnType<typeof startFakeDirectus>>;
