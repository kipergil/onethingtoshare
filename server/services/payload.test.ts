import { describe, expect, it } from "vitest";
import { pickCreateSchema, pickUpdateSchema, profileUpdateSchema } from "../../shared/schemas.js";
import { shapePickCreate, shapePickUpdate, shapeProfileUpdate } from "./payload.js";

describe("update payload shaping", () => {
  it("an untouched field is absent, not null", () => {
    const patch = shapePickUpdate(pickUpdateSchema.parse({ title: "New title" }));
    expect(patch).toEqual({ title: "New title" });
    expect("status" in patch).toBe(false);
    expect("note" in patch).toBe(false);
  });

  it("an explicitly cleared field is sent as null", () => {
    expect(shapePickUpdate(pickUpdateSchema.parse({ note: "", link_url: "" }))).toEqual({ note: null, link_url: null });
  });

  it("never lets a profile update touch admin rights or identity", () => {
    const sneaky = { display_name: "Ada", is_admin: true, external_user_id: "user_evil" };
    expect(profileUpdateSchema.safeParse(sneaky).success).toBe(false);
    expect(shapeProfileUpdate(sneaky as never)).toEqual({ display_name: "Ada" });
  });

  it("rejects unknown keys on a pick update", () => {
    expect(pickUpdateSchema.safeParse({ title: "x", member: "someone-else" }).success).toBe(false);
  });
});

describe("removed fields", () => {
  it("season and place are no longer accepted", () => {
    expect(pickCreateSchema.safeParse({ kind: "book", title: "Dune", season: 2026 }).data).not.toHaveProperty("season");
    expect(pickUpdateSchema.safeParse({ season: 2026 }).success).toBe(false);
    expect(pickUpdateSchema.safeParse({ place: "Paris" }).success).toBe(false);
  });
});

describe("create payload shaping", () => {
  it("omits optional newer fields the member left empty", () => {
    const data = shapePickCreate("m1", pickCreateSchema.parse({ kind: "book", title: "Dune", image_url: "", images: [] }));
    expect(data).toEqual({ member: "m1", kind: "book", title: "Dune", creator: null, note: null, link_url: null, status: "published" });
  });

  it("normalises a typed link", () => {
    const data = shapePickCreate("m1", pickCreateSchema.parse({ kind: "place", title: "Kew", link_url: "kew.org/visit" }));
    expect(data.link_url).toBe("https://kew.org/visit");
  });
});
