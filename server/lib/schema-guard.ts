/**
 * Schema tolerance for Directus.
 *
 * Directus rejects a whole request when any one requested field is unknown to
 * its schema. When a deploy outruns `directus:schema:apply`, a single new field
 * name would take down every read and write of its collection. This guard:
 *
 *  - knows which fields were added since the last applied migration (OPTIONAL_FIELDS);
 *  - on a failed read/update, probes which of those exist, prunes the missing ones
 *    from the field list IN PLACE (and from the payload), and retries ONCE;
 *  - never retries a create: Directus can insert the row and only then reject the
 *    response projection, so a retry would duplicate the record. Creates settle the
 *    schema question BEFORE they are sent;
 *  - caches probe results for a limited time (default 5 minutes) so a long-lived
 *    process notices when the migration lands, without probing on every request.
 */

/** Fields added since the last applied migration, per collection (top-level names only). */
export const OPTIONAL_FIELDS: Record<string, readonly string[]> = {
  otts_picks: ["place", "image_url"],
  otts_members: ["bio"],
};

export const PROBE_TTL_MS = 5 * 60 * 1000;

/** Returns true when the field exists and is readable; false when Directus refuses it. Throws when Directus is unreachable. */
export type FieldProbe = (collection: string, field: string) => Promise<boolean>;

interface CacheEntry {
  missing: Set<string>;
  at: number;
}

export interface SchemaGuardOptions {
  probe: FieldProbe;
  optionalFields?: Record<string, readonly string[]>;
  ttlMs?: number;
  now?: () => number;
}

const rootOf = (field: string) => field.split(".")[0];

/** Remove entries whose root field is in `missing`, mutating `fields`. Returns how many were removed. */
export function pruneFields(fields: string[], missing: Set<string>): number {
  let removed = 0;
  for (let i = fields.length - 1; i >= 0; i--) {
    if (missing.has(rootOf(fields[i]))) {
      fields.splice(i, 1);
      removed++;
    }
  }
  return removed;
}

/** Remove keys in `missing` from a payload, mutating it. Returns the dropped keys. */
export function prunePayload(payload: Record<string, unknown>, missing: Set<string>): string[] {
  const dropped: string[] = [];
  for (const key of Object.keys(payload)) {
    if (missing.has(key)) {
      delete payload[key];
      dropped.push(key);
    }
  }
  return dropped;
}

export class SchemaGuard {
  private readonly probe: FieldProbe;
  private readonly optional: Record<string, readonly string[]>;
  private readonly ttlMs: number;
  private readonly now: () => number;
  private readonly cache = new Map<string, CacheEntry>();
  private readonly inflight = new Map<string, Promise<Set<string>>>();

  constructor(opts: SchemaGuardOptions) {
    this.probe = opts.probe;
    this.optional = opts.optionalFields ?? OPTIONAL_FIELDS;
    this.ttlMs = opts.ttlMs ?? PROBE_TTL_MS;
    this.now = opts.now ?? Date.now;
  }

  private optionalFor(collection: string): readonly string[] {
    return this.optional[collection] ?? [];
  }

  /** Missing optional fields from a still-fresh cache entry, or undefined when stale/absent. */
  private freshMissing(collection: string): Set<string> | undefined {
    const entry = this.cache.get(collection);
    if (!entry) return undefined;
    if (this.now() - entry.at > this.ttlMs) {
      this.cache.delete(collection);
      return undefined;
    }
    return entry.missing;
  }

  /** Probe every optional field of a collection (deduplicating concurrent probes). */
  async missingFields(collection: string, opts: { fresh?: boolean } = {}): Promise<Set<string>> {
    if (!opts.fresh) {
      const cached = this.freshMissing(collection);
      if (cached) return cached;
    }
    const running = this.inflight.get(collection);
    if (running) return running;
    const task = (async () => {
      const missing = new Set<string>();
      for (const field of this.optionalFor(collection)) {
        if (!(await this.probe(collection, field))) missing.add(field);
      }
      this.cache.set(collection, { missing, at: this.now() });
      return missing;
    })();
    this.inflight.set(collection, task);
    try {
      return await task;
    } finally {
      this.inflight.delete(collection);
    }
  }

  /** "collection.field" for every optional field currently missing — for the health route. */
  async pendingMigration(): Promise<string[]> {
    const out: string[] = [];
    for (const collection of Object.keys(this.optional)) {
      for (const field of await this.missingFields(collection)) out.push(`${collection}.${field}`);
    }
    return out.sort();
  }

  /**
   * Run a read (or idempotent update/delete). `fields` and `payload` are pruned in place.
   * On failure, if optional fields were in play, re-probe, prune, and retry exactly once.
   */
  async run<T>(
    collection: string,
    fields: string[],
    op: (fields: string[]) => Promise<T>,
    payload?: Record<string, unknown>,
  ): Promise<T> {
    const known = this.freshMissing(collection);
    if (known) {
      pruneFields(fields, known);
      if (payload) prunePayload(payload, known);
    }
    try {
      return await op(fields);
    } catch (err) {
      const optional = new Set(this.optionalFor(collection));
      const inPlay =
        fields.some((f) => optional.has(rootOf(f))) ||
        (payload !== undefined && Object.keys(payload).some((k) => optional.has(k)));
      if (!inPlay) throw err;
      const missing = await this.missingFields(collection, { fresh: true });
      const removed = pruneFields(fields, missing) + (payload ? prunePayload(payload, missing).length : 0);
      if (removed === 0) throw err;
      return op(fields);
    }
  }

  /**
   * Run a create. The schema question is settled first (cached probe), the field list and
   * payload are pruned, and the request is sent once. A failure is never retried.
   */
  async create<T>(
    collection: string,
    fields: string[],
    payload: Record<string, unknown>,
    op: (fields: string[], payload: Record<string, unknown>) => Promise<T>,
  ): Promise<T> {
    const missing = await this.missingFields(collection);
    pruneFields(fields, missing);
    prunePayload(payload, missing);
    return op(fields, payload);
  }
}
