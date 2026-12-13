/**
 * "My one": a member marks one of their picks as THE one — overall for its kind, or for
 * one of its tags ("my one for Drama"). Each slot holds at most one of their picks; marking
 * another moves the old one to "previously my one". Pure: the service applies the result.
 */
import { categoryLabel, isCategoryOf } from "./categories.js";
import { PICK_KIND_LABELS, type PickKind } from "./enums.js";

/** The kind-wide slot: "my one book", whatever its tags. */
export const MY_ONE_OVERALL = "*";

/** The slots a pick can hold: its kind overall, and each of its tags. */
export function myOneSlots(categories: readonly string[]): string[] {
  return [MY_ONE_OVERALL, ...categories];
}

export function isMyOneSlot(kind: PickKind, categories: readonly string[], value: string): boolean {
  return value === MY_ONE_OVERALL || (categories.includes(value) && isCategoryOf(kind, value));
}

/** "Overall" for the kind-wide slot, the tag's label otherwise. */
export function myOneLabel(kind: PickKind, value: string): string {
  return value === MY_ONE_OVERALL ? `Overall ${PICK_KIND_LABELS[kind].noun}` : categoryLabel(kind, value);
}

/** Slots still valid for a pick's kind and tags, deduplicated, kind-wide first. */
export function keepMyOne(kind: PickKind, categories: readonly string[], values: readonly string[] | null | undefined): string[] {
  const out = [...new Set(values ?? [])].filter((v) => isMyOneSlot(kind, categories, v));
  return out.sort((a, b) => (a === MY_ONE_OVERALL ? -1 : b === MY_ONE_OVERALL ? 1 : 0));
}

export interface MyOneHolder {
  id: string;
  title: string;
  my_one: string[];
  former_my_one: string[];
}

export interface MyOnePlan {
  /** The pick's new slots and history. */
  target: { my_one: string[]; former_my_one: string[] };
  /** Other picks of the member (same kind) that lose a slot to it. */
  displaced: Array<{ id: string; title: string; lost: string[]; my_one: string[]; former_my_one: string[] }>;
}

/**
 * Give `target` exactly `wanted` slots. Every slot it newly takes is taken from whichever
 * of the member's other picks held it, which keeps it as "previously". A slot the target
 * gives up is simply dropped (it was never replaced); one it takes back stops being "previously".
 */
export function planMyOne(target: MyOneHolder, wanted: readonly string[], others: readonly MyOneHolder[]): MyOnePlan {
  const next = [...new Set(wanted)];
  const gained = next.filter((v) => !target.my_one.includes(v));
  const displaced = others
    .filter((o) => o.id !== target.id)
    .flatMap((o) => {
      const lost = o.my_one.filter((v) => gained.includes(v));
      if (!lost.length) return [];
      return [
        {
          id: o.id,
          title: o.title,
          lost,
          my_one: o.my_one.filter((v) => !lost.includes(v)),
          former_my_one: [...new Set([...o.former_my_one, ...lost])],
        },
      ];
    });
  return {
    target: { my_one: next, former_my_one: target.former_my_one.filter((v) => !next.includes(v)) },
    displaced,
  };
}
