/** Normalise values the way Directus round-trips them, so an unchanged definition compares equal. */
function norm(v: unknown): unknown {
  if (v === undefined) return null;
  if (Array.isArray(v)) return v.map(norm);
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v as object).sort()) out[k] = norm((v as Record<string, unknown>)[k]);
    return out;
  }
  if (typeof v === "number") return String(v);
  return v;
}

export const same = (a: unknown, b: unknown) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));

/**
 * The keys of `desired` whose values differ from `actual`. Only declared keys are
 * compared: anything Directus adds on its own is left alone.
 */
export function drift<T extends Record<string, unknown>>(desired: T, actual: Record<string, unknown> | null | undefined): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(desired) as Array<keyof T>) {
    if (!same(desired[key], actual?.[key as string])) out[key] = desired[key];
  }
  return out;
}

export const isEmpty = (o: object) => Object.keys(o).length === 0;
