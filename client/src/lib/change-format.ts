/** How a suggested change's fields and values read on the review screen. */
import { categoryLabel } from "@shared/categories";
import { PICK_KIND_CREATOR, isPickKind, type PickKind, type SuggestableField } from "@shared/enums";
import type { ChangeRequest } from "@shared/types";
import { kindLabel } from "./format";

export function fieldLabel(field: SuggestableField, kind: PickKind | undefined): string {
  switch (field) {
    case "kind": return "Type";
    case "title": return "Title";
    case "creator": return kind ? PICK_KIND_CREATOR[kind].label : "By";
    case "note": return "Why share it";
    case "link_url": return "Link";
    case "image_url": return "Cover";
    case "categories": return "Tags";
  }
}

/** A value as text; "—" for nothing. Tags are named for the kind they'd belong to. */
export function valueText(field: SuggestableField, value: unknown, kind: PickKind | undefined): string {
  if (value == null || value === "" || (Array.isArray(value) && value.length === 0)) return "—";
  if (field === "kind") return isPickKind(value) ? kindLabel(value) : String(value);
  if (field === "categories" && Array.isArray(value)) return value.map((v) => (kind ? categoryLabel(kind, String(v)) : String(v))).join(", ");
  return String(value);
}

/** The kind the suggestion would leave the pick with (tags are labelled for it). */
export function kindAfter(request: ChangeRequest): PickKind | undefined {
  const k = request.changes.find((c) => c.field === "kind")?.after;
  return isPickKind(k) ? k : request.pick?.kind;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** True when the pick has changed since the suggestion was made (the reviewer should look twice). */
export function changedSince(c: ChangeRequest["changes"][number]): boolean {
  if (Array.isArray(c.before) && Array.isArray(c.now)) return c.before.length !== c.now.length || c.before.some((v) => !(c.now as unknown[]).includes(v));
  return !same(c.before, c.now);
}
