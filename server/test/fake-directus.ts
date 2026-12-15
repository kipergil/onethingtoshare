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
  /** m2o fields whose rows keep living (set to null) when the related row is deleted */
  setNull?: string[];
  /** fields that must be unique */
  unique?: string[];
  /** Anyone (no token) may create rows here, as Directus's public role does for the shared feedback collection. */
  publicCreate?: boolean;
  rows: Array<Record<string, unknown>>;
}

export type FakeSchema = Record<string, FakeCollection>;

export interface RecordedRequest {
  method: string;
  collection: string;
  id?: string;
  fields: string[];
  status: number;
  /** A copy of the JSON body sent, if any. */
  body?: unknown;
}

// Columns that exist in the live database. season/place/tier/stripe_customer_id are no longer
// used by the app but stay in Directus (schema:apply never drops a column).
const PICK_FIELDS_V1 = ["id", "member", "kind", "title", "creator", "note", "season", "link_url", "image_url", "place", "status", "date_created", "date_updated"];
const MEMBER_FIELDS_V1 = ["id", "external_user_id", "username", "display_name", "avatar_url", "bio", "tier", "stripe_customer_id", "is_admin", "date_created", "date_updated"];

/** The schema as it was BEFORE the latest migrations: no picks.images or picks.categories, no likes or comments. */
export function oldSchema(): FakeSchema {
  return {
    otts_members: { fields: [...MEMBER_FIELDS_V1], unique: ["external_user_id", "username"], rows: [] },
    otts_picks: { fields: [...PICK_FIELDS_V1], relations: { member: "otts_members" }, rows: [] },
  };
}

/** The current schema, matching directus/src/schema/definitions.ts. */
export function currentSchema(): FakeSchema {
  const s = oldSchema();
  s.otts_picks.fields.push("images", "categories", "my_one", "former_my_one", "completeness", "like_count", "title_tr", "note_tr", "title_en", "note_en", "search_text");
  s.otts_members.fields.push("feed_filters", "email", "role");
  s.otts_likes = { fields: ["id", "pick", "member", "key", "date_created"], relations: { pick: "otts_picks", member: "otts_members" }, unique: ["key"], rows: [] };
  s.otts_dislikes = { fields: ["id", "pick", "member", "key", "date_created"], relations: { pick: "otts_picks", member: "otts_members" }, unique: ["key"], rows: [] };
  s.otts_change_requests = {
    fields: ["id", "type", "pick_title", "pick", "member", "owner", "changes", "before", "message", "status", "reviewer", "review_note", "date_reviewed", "date_created"],
    relations: { pick: "otts_picks", member: "otts_members", owner: "otts_members", reviewer: "otts_members" },
    setNull: ["pick"],
    rows: [],
  };
  s.otts_comments = { fields: ["id", "pick", "member", "body", "date_created"], relations: { pick: "otts_picks", member: "otts_members" }, rows: [] };
  s.otts_collections = {
    fields: ["id", "status", "position", "slug", "emoji", "title", "title_tr", "description", "description_tr", "q", "types", "with_image", "with_link", "sort", "featured", "date_created", "date_updated"],
    unique: ["slug"],
    rows: [],
  };
  return s;
}

/** The app's file folder, and another project's, which the service policy cannot touch. */
export const APP_FOLDER_ID = "0f0f0f0f-0000-4000-8000-000000000001";
export const OTHER_FOLDER_ID = "0f0f0f0f-0000-4000-8000-000000000002";

export interface FakeFile {
  id: string;
  folder: string | null;
  description: string | null;
  type: string;
  bytes: Uint8Array;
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
        case "_neq":
          // Real Directus refuses this outright ("Use _empty or _nempty instead").
          if (arg === "") throw new Error('Invalid query. You can\'t filter for an empty string in "_neq".');
          return String(v) !== String(arg);
        case "_gte": return v != null && String(v) >= String(arg);
        // Like Directus: a uuid can be sorted but not compared.
        case "_lt": if (field === "id") throw new Error('Invalid query. "uuid" field type does not contain the "_lt" filter operator.');
          return v != null && (typeof v === "number" ? v < Number(arg) : String(v) < String(arg));
        case "_gt": if (field === "id") throw new Error('Invalid query. "uuid" field type does not contain the "_gt" filter operator.');
          return v != null && (typeof v === "number" ? v > Number(arg) : String(v) > String(arg));
        case "_in": return (arg as unknown[]).includes(v);
        // A csv field is stored as "a,b": _contains is a substring match on that text.
        case "_contains": return (Array.isArray(v) ? v.join(",") : String(v ?? "")).includes(String(arg));
        case "_nnull": return v != null;
        // SQL NOT LIKE: a null never matches.
        case "_ncontains": return v != null && !String(v).includes(String(arg));
        case "_icontains": return String(v ?? "").toLowerCase().includes(String(arg).toLowerCase());
        case "_nempty": {
          const empty = v == null || v === "" || (Array.isArray(v) && v.length === 0);
          return arg ? !empty : empty;
        }
        case "_null": return arg ? v == null : v != null;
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
  const folders = [
    { id: APP_FOLDER_ID, name: "onethingtoshare", parent: null },
    { id: OTHER_FOLDER_ID, name: "someone-elses-project", parent: null },
  ];
  const files = new Map<string, FakeFile>();
  /** Widths the asset endpoint was asked for, in order. */
  const assetWidths: Array<string | null> = [];
  // The service policy only reaches files in the app's folder (permission filter folder = app folder).
  const reachable = (id: string) => {
    const f = files.get(id);
    return f && f.folder === APP_FOLDER_ID ? f : null;
  };

  /** /folders, /files and /assets: the system routes the app uses for uploads. */
  async function handleSystem(method: string, url: URL, raw: Buffer, contentType: string): Promise<{ status: number; body?: unknown; bytes?: Uint8Array; type?: string } | null> {
    if (url.pathname === "/folders" && method === "GET") {
      const filter = url.searchParams.get("filter") ? JSON.parse(url.searchParams.get("filter")!) : undefined;
      return { status: 200, body: { data: folders.filter((f) => matches(f, filter)).map((f) => ({ id: f.id })) } };
    }
    if (url.pathname === "/files" && method === "POST") {
      const form = await new Response(raw, { headers: { "content-type": contentType } }).formData();
      const file = form.get("file");
      const folder = String(form.get("folder") ?? "") || null;
      // Mirrors the create validation: folder submitted AND equal to the app's folder.
      if (folder !== APP_FOLDER_ID || !(file instanceof Blob)) return forbidden("folder", "directus_files");
      const id = randomUUID();
      files.set(id, { id, folder, description: String(form.get("description") ?? "") || null, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) });
      return { status: 200, body: { data: { id } } };
    }
    const fm = /^\/files\/([^/]+)$/.exec(url.pathname);
    if (fm) {
      const f = reachable(fm[1]);
      if (!f) return forbidden("id", "directus_files");
      if (method === "GET") return { status: 200, body: { data: { id: f.id, folder: f.folder, description: f.description } } };
      if (method === "DELETE") {
        files.delete(f.id);
        return { status: 204 };
      }
    }
    const am = /^\/assets\/([^/]+)$/.exec(url.pathname);
    if (am && method === "GET") {
      const f = reachable(am[1]);
      if (!f) return forbidden("id", "directus_files");
      assetWidths.push(url.searchParams.get("width"));
      return { status: 200, bytes: f.bytes, type: url.searchParams.get("format") === "webp" ? "image/webp" : f.type };
    }
    return null;
  }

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
      // aggregate={"count":"*"} (the SDK) or aggregate[count]=* (REST): one row with the count as a string.
      if (url.searchParams.get("aggregate[count]") || JSON.parse(url.searchParams.get("aggregate") ?? "{}").count) {
        const by = url.searchParams.get("groupBy");
        if (!by) return { status: 200, body: { data: [{ count: String(rows.length) }] } };
        const bad = unknownField(collection, [by]);
        if (bad) return forbidden(bad, collection);
        const groups = new Map<unknown, number>();
        for (const r of rows) groups.set(r[by], (groups.get(r[by]) ?? 0) + 1);
        return { status: 200, body: { data: [...groups].map(([k, n]) => ({ [by]: k, count: String(n) })) } };
      }
      const sort = url.searchParams.get("sort");
      if (sort) {
        // Like Directus: each key in turn; an unknown key fails the whole read.
        const keys = sort.split(",").map((k) => ({ desc: k.startsWith("-"), key: k.replace(/^-/, "") }));
        const bad = unknownField(collection, keys.map((k) => k.key));
        if (bad) return forbidden(bad, collection);
        const cmp = (x: unknown, y: unknown) => {
          if (x == null || y == null) return x == null ? (y == null ? 0 : -1) : 1;
          if (typeof x === "number" && typeof y === "number") return x - y;
          return String(x) < String(y) ? -1 : String(x) > String(y) ? 1 : 0;
        };
        rows = [...rows].sort((a, b) => {
          for (const k of keys) {
            const c = cmp(a[k.key], b[k.key]);
            if (c) return k.desc ? -c : c;
          }
          return 0;
        });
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
      // ON DELETE CASCADE: rows pointing at the deleted one go with it.
      for (const other of Object.values(schema)) {
        for (const [field, rel] of Object.entries(other.relations ?? {})) {
          if (rel !== collection) continue;
          // ON DELETE SET NULL where declared: the row stays, without the link.
          if (other.setNull?.includes(field)) {
            for (const r of other.rows) if (r[field] === id) r[field] = null;
          } else {
            other.rows = other.rows.filter((r) => r[field] !== id);
          }
        }
      }
      return { status: 204 };
    }
    return { status: 405, body: { errors: [{ message: "Method not allowed" }] } };
  }

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", async () => {
      const url = new URL(req.url ?? "/", "http://fake");
      const publicCreate = !req.headers.authorization && req.method === "POST" && schema[/^\/items\/([^/]+)$/.exec(url.pathname)?.[1] ?? ""]?.publicCreate;
      if (!publicCreate && req.headers.authorization !== `Bearer ${token}`) {
        res.writeHead(401, { "content-type": "application/json" });
        return res.end(JSON.stringify({ errors: [{ message: "Invalid token", extensions: { code: "INVALID_CREDENTIALS" } }] }));
      }
      const system = await handleSystem(req.method ?? "GET", url, Buffer.concat(chunks), String(req.headers["content-type"] ?? ""));
      if (system) {
        requests.push({ method: req.method ?? "GET", collection: url.pathname, fields: [], status: system.status });
        if (system.bytes) {
          res.writeHead(system.status, { "content-type": system.type!, "content-length": String(system.bytes.length) });
          return res.end(Buffer.from(system.bytes));
        }
        if (system.body === undefined) {
          res.writeHead(system.status);
          return res.end();
        }
        res.writeHead(system.status, { "content-type": "application/json" });
        return res.end(JSON.stringify(system.body));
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
        body: raw ? JSON.parse(raw) : undefined,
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
    files,
    assetWidths,
    /** Simulate `schema:apply` landing while the app is running. */
    migrate(collection: string, field: string) {
      if (!schema[collection].fields.includes(field)) schema[collection].fields.push(field);
    },
    /** Simulate `schema:apply` creating a collection while the app is running. */
    addCollection(collection: string, def: FakeCollection) {
      schema[collection] ??= def;
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
export type FakeDirectus = Awaited<ReturnType<typeof startFakeDirectus>>;
