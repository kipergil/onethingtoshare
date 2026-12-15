/** Searching and ordering the list of collections (the /collections page). Pure: no I/O. */
import { foldText, searchWords } from "./search-text.js";

export const COLLECTION_SORTS = ["editors", "name", "most", "fewest", "newest"] as const;
export type CollectionSort = (typeof COLLECTION_SORTS)[number];

export const COLLECTION_SORT_LABELS: Record<CollectionSort, string> = {
  editors: "Editors' order",
  name: "Name A–Z",
  most: "Most picks",
  fewest: "Fewest picks",
  newest: "Newest first",
};

export const isCollectionSort = (v: unknown): v is CollectionSort => typeof v === "string" && (COLLECTION_SORTS as readonly string[]).includes(v);

export interface ListedCollection {
  title: string;
  title_tr: string | null;
  description: string | null;
  description_tr: string | null;
  count: number;
  created_at?: string | null;
}

/**
 * The collections matching every word of `q` (in English or Turkish, accents ignored), in `sort` order.
 * The editors' order is the order the list arrives in; every other order breaks ties by it.
 */
export function findCollections<T extends ListedCollection>(list: readonly T[], q: string, sort: CollectionSort = "editors"): T[] {
  const words = searchWords(q);
  const found = list
    .map((c, i) => ({ c, i, text: foldText([c.title, c.title_tr, c.description, c.description_tr].filter(Boolean).join(" ")) }))
    .filter(({ text }) => words.every((w) => text.includes(w)));
  const by: Record<CollectionSort, (a: (typeof found)[number], b: (typeof found)[number]) => number> = {
    editors: () => 0,
    name: (a, b) => a.c.title.localeCompare(b.c.title, "en", { sensitivity: "base" }),
    most: (a, b) => b.c.count - a.c.count,
    fewest: (a, b) => a.c.count - b.c.count,
    newest: (a, b) => (b.c.created_at ?? "").localeCompare(a.c.created_at ?? ""),
  };
  return found.sort((a, b) => by[sort](a, b) || a.i - b.i).map(({ c }) => c);
}
