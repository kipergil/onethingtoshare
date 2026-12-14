import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import type { Pick } from "@shared/types";
import { findListedPick } from "./queries";

const pick = (id: string): Pick => ({
  id, kind: "book", title: `Book ${id}`, creator: null, note: null, link_url: null, image_url: null,
  status: "published", date_created: "2026-12-01T10:00:00Z", date_updated: null,
  member: { id: "m1", username: "freda", display_name: "Freda", avatar_url: null },
});

describe("findListedPick", () => {
  it("finds a pick in any list already loaded: feed pages, a profile's ones, More like this", () => {
    const qc = new QueryClient();
    qc.setQueryData(["feed", "everything"], { pages: [{ picks: [pick("a")] }, { picks: [pick("b")] }], pageParams: [1, 2] });
    qc.setQueryData(["profile", "freda"], { pages: [{ picks: [], ones: [pick("c")] }], pageParams: [1] });
    qc.setQueryData(["similar", "x"], { picks: [pick("d")] });
    expect(["a", "b", "c", "d"].map((id) => findListedPick(qc, id)?.title)).toEqual(["Book a", "Book b", "Book c", "Book d"]);
  });

  it("finds nothing for a pick no list has, and ignores unrelated answers", () => {
    const qc = new QueryClient();
    qc.setQueryData(["me"], { member: { id: "m1" } });
    qc.setQueryData(["social", "a"], { likes: 3 });
    expect(findListedPick(qc, "zzz")).toBeUndefined();
  });
});
