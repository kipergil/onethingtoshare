/**
 * schema:apply — idempotent. Creates what is missing, updates what drifted,
 * and NEVER drops a column, a collection, or data. Run it twice: the second run
 * reports no changes. Pass --dry-run to only print the plan.
 */
import {
  createCollection,
  createField,
  createFolder,
  createRelation,
  readCollections,
  readFieldsByCollection,
  readFolders,
  readRelations,
  updateCollection,
  updateField,
} from "@directus/sdk";
import { adminClient, call, describeError, DRY_RUN, type AdminClient } from "../lib/client.js";
import { drift, isEmpty } from "../lib/diff.js";
import { COLLECTIONS, FILE_FOLDER } from "./definitions.js";
import type { CollectionDef, FieldDef } from "./presets.js";

interface Change {
  kind: "create" | "update" | "warn";
  what: string;
  detail?: unknown;
}

export async function planAndApply(client: AdminClient, opts: { dryRun: boolean }): Promise<Change[]> {
  const changes: Change[] = [];
  const act = async (change: Change, fn: () => Promise<unknown>) => {
    changes.push(change);
    if (!opts.dryRun && change.kind !== "warn") await fn();
  };

  const existing = new Map<string, any>((await call<any[]>(client, readCollections())).map((c) => [c.collection, c]));

  for (const def of COLLECTIONS) {
    const current = existing.get(def.collection);
    if (!current) {
      const pk = def.fields.find((f) => f.field === "id");
      await act({ kind: "create", what: `collection ${def.collection}` }, () =>
        call(client, createCollection({ collection: def.collection, meta: def.meta, schema: def.schema, ...(pk ? { fields: [pk] } : {}) } as never)),
      );
    } else {
      if ((def.schema === null) !== (current.schema === null)) {
        changes.push({ kind: "warn", what: `collection ${def.collection} exists with a different folder/table shape — left alone` });
        continue;
      }
      const metaDrift = drift(def.meta, current.meta);
      if (!isEmpty(metaDrift)) {
        await act({ kind: "update", what: `collection ${def.collection} meta`, detail: metaDrift }, () =>
          call(client, updateCollection(def.collection, { meta: metaDrift } as never)),
        );
      }
    }
    if (def.schema !== null) await applyFields(client, def, !current, act, changes, opts.dryRun);
  }

  const relations = await call<any[]>(client, readRelations());
  for (const def of COLLECTIONS) {
    for (const rel of def.relations ?? []) {
      const current = relations.find((r) => r.collection === rel.collection && r.field === rel.field);
      if (!current) {
        await act({ kind: "create", what: `relation ${rel.collection}.${rel.field} -> ${rel.related_collection}` }, () =>
          call(client, createRelation(rel as never)),
        );
      } else if (current.related_collection !== rel.related_collection) {
        changes.push({ kind: "warn", what: `relation ${rel.collection}.${rel.field} points at ${current.related_collection}; not changed` });
      } else {
        const schemaDrift = drift(rel.schema, current.schema);
        if (!isEmpty(schemaDrift)) {
          changes.push({ kind: "warn", what: `relation ${rel.collection}.${rel.field} on_delete differs (${current.schema?.on_delete}); change it by hand if intended` });
        }
      }
    }
  }
  // The file folder for uploads: found by name at the top level, created when missing.
  const folders = await call<any[]>(client, readFolders({ filter: { name: { _eq: FILE_FOLDER }, parent: { _null: true } }, fields: ["id"], limit: 1 } as never));
  if (!folders.length) {
    await act({ kind: "create", what: `file folder ${FILE_FOLDER}` }, () => call(client, createFolder({ name: FILE_FOLDER } as never)));
  }
  return changes;
}

async function applyFields(
  client: AdminClient,
  def: CollectionDef,
  freshlyCreated: boolean,
  act: (c: Change, fn: () => Promise<unknown>) => Promise<void>,
  changes: Change[],
  dryRun: boolean,
) {
  const current = freshlyCreated && dryRun ? [] : await call<any[]>(client, readFieldsByCollection(def.collection));
  const byName = new Map(current.map((f) => [f.field, f]));
  for (const field of def.fields) {
    const live = byName.get(field.field);
    if (!live) {
      if (field.field === "id" && freshlyCreated) continue; // created with the collection
      await act({ kind: "create", what: `field ${def.collection}.${field.field}` }, () =>
        call(client, createField(def.collection, { field: field.field, type: field.type, meta: field.meta, schema: createSchema(field) } as never)),
      );
      continue;
    }
    if (!sameType(field.type, live.type)) {
      changes.push({ kind: "warn", what: `field ${def.collection}.${field.field} is ${live.type}, declared ${field.type} — type changes are never applied automatically` });
    }
    const metaDrift = metaDriftOf(field, live.meta);
    const schemaDrift = field.schema ? drift(comparableSchema(field), live.schema) : {};
    if (!isEmpty(metaDrift) || !isEmpty(schemaDrift)) {
      await act({ kind: "update", what: `field ${def.collection}.${field.field}`, detail: { ...metaDrift, ...schemaDrift } }, () =>
        call(
          client,
          updateField(def.collection, field.field, {
            ...(isEmpty(metaDrift) ? {} : { meta: metaDrift }),
            ...(isEmpty(schemaDrift) ? {} : { schema: schemaDrift }),
          } as never),
        ),
      );
    }
  }
}

/**
 * Directus reports some types per database: a uuid foreign key reads back as "string"
 * on SQLite/MySQL, a timestamp as "dateTime". Those are the same column, not drift.
 */
const TYPE_EQUIVALENTS: Record<string, string[]> = { uuid: ["string"], timestamp: ["dateTime"] };
export const sameType = (declared: string, live: string) => declared === live || (TYPE_EQUIVALENTS[declared] ?? []).includes(live);

/**
 * Meta drift, except `special`: Directus adds database-specific flags to it (e.g.
 * "cast-timestamp" on SQLite). We only require our flags to be present, and an update
 * sends the UNION so a drift fix can never remove something Directus relies on.
 */
export function metaDriftOf(field: FieldDef, liveMeta: Record<string, unknown> | null | undefined) {
  const { special, ...rest } = field.meta as { special?: string[] } & Record<string, unknown>;
  const out: Record<string, unknown> = drift(rest, liveMeta);
  if (special) {
    const live = Array.isArray(liveMeta?.special) ? (liveMeta!.special as string[]) : [];
    if (special.some((s) => !live.includes(s))) out.special = Array.from(new Set([...live, ...special]));
  }
  return out;
}

/** What we send on create. */
function createSchema(field: FieldDef) {
  return field.schema ? { ...field.schema } : null;
}

/** What we compare for drift: the primary key flag is fixed at creation and never updated. */
function comparableSchema(field: FieldDef) {
  const { is_primary_key: _pk, ...rest } = field.schema ?? {};
  return rest;
}

async function main() {
  const client = adminClient();
  try {
    const changes = await planAndApply(client, { dryRun: DRY_RUN });
    const applied = changes.filter((c) => c.kind !== "warn");
    for (const c of changes) {
      const tag = c.kind === "warn" ? "WARN  " : DRY_RUN ? "PLAN  " : c.kind === "create" ? "CREATE" : "UPDATE";
      console.log(`${tag} ${c.what}${c.detail ? " " + JSON.stringify(c.detail) : ""}`);
    }
    console.log(applied.length === 0 ? "Schema is up to date — no changes." : `${DRY_RUN ? "Would apply" : "Applied"} ${applied.length} change(s).`);
  } catch (err) {
    console.error("schema:apply failed:", describeError(err));
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
