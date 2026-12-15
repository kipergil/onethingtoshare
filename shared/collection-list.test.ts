import { describe, expect, it } from "vitest";
import { findCollections, type ListedCollection } from "./collection-list.js";

const c = (title: string, count: number, extra: Partial<ListedCollection> = {}): ListedCollection => ({
  title, title_tr: null, description: null, description_tr: null, count, ...extra,
});
const list = [
  c("Breakfast Table", 40, { title_tr: "Kahvaltı Sofrası", created_at: "2026-12-10" }),
  c("Bakeries & Patisseries", 89, { description: "Simit, börek and cakes", created_at: "2026-12-14" }),
  c("Lidl's Hidden Gems", 12, { created_at: "2026-12-12" }),
  c("apple of my eye", 12, { created_at: "2026-12-12" }),
];
const titles = (l: ListedCollection[]) => l.map((x) => x.title);

describe("findCollections", () => {
  it("keeps the editors' order when nothing is asked", () => {
    expect(titles(findCollections(list, ""))).toEqual(titles(list));
  });
  it("matches every word, in English or Turkish, accents and case ignored", () => {
    expect(titles(findCollections(list, "kahvalti"))).toEqual(["Breakfast Table"]);
    expect(titles(findCollections(list, "BÖREK simit"))).toEqual(["Bakeries & Patisseries"]);
    expect(findCollections(list, "simit lidl")).toEqual([]);
  });
  it("sorts by name, size and age, ties keep the editors' order", () => {
    expect(titles(findCollections(list, "", "name"))).toEqual(["apple of my eye", "Bakeries & Patisseries", "Breakfast Table", "Lidl's Hidden Gems"]);
    expect(titles(findCollections(list, "", "most"))).toEqual(["Bakeries & Patisseries", "Breakfast Table", "Lidl's Hidden Gems", "apple of my eye"]);
    expect(titles(findCollections(list, "", "fewest"))).toEqual(["Lidl's Hidden Gems", "apple of my eye", "Breakfast Table", "Bakeries & Patisseries"]);
    expect(titles(findCollections(list, "", "newest"))).toEqual(["Bakeries & Patisseries", "Lidl's Hidden Gems", "apple of my eye", "Breakfast Table"]);
  });
  it("never reorders the list it was given", () => {
    const before = titles(list);
    findCollections(list, "", "name");
    expect(titles(list)).toEqual(before);
  });
});
