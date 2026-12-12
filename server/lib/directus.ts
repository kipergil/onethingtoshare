import { createDirectus, readItems, rest, staticToken } from "@directus/sdk";
import type { FieldProbe } from "./schema-guard.js";

/**
 * The Directus client. Server-only: it carries the service token.
 * Nothing outside server/storage.ts should import this module.
 */
export function createDirectusClient(url: string, token: string) {
  return createDirectus(url.replace(/\/+$/, "")).with(staticToken(token)).with(rest());
}
export type DirectusClient = ReturnType<typeof createDirectusClient>;

/** True when the error is an HTTP response from Directus (as opposed to a network failure). */
export function isDirectusResponseError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  return "errors" in err || "response" in err;
}

/** Directus error codes, flattened, for logging and mapping. */
export function directusErrorCodes(err: unknown): string[] {
  if (!err || typeof err !== "object" || !("errors" in err)) return [];
  const errors = (err as { errors?: Array<{ extensions?: { code?: string } }> }).errors ?? [];
  return errors.map((e) => e.extensions?.code ?? "UNKNOWN");
}

/**
 * A probe asks for exactly one field with limit 1. Directus validates the field list
 * before querying, so an unknown (or unreadable) field fails even on an empty table.
 * Network failures are rethrown: "unreachable" must not be mistaken for "missing".
 */
export function createFieldProbe(client: DirectusClient): FieldProbe {
  return async (collection, field) => {
    try {
      await client.request(readItems(collection as never, { fields: [field], limit: 1 } as never));
      return true;
    } catch (err) {
      if (isDirectusResponseError(err)) return false;
      throw err;
    }
  };
}
