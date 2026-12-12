import { describe, expect, it } from "vitest";
import { pickCreateSchema } from "./schemas.js";
import { isValidUsername, kindsHeadline, normalizeLink, slugifyUsername } from "./text.js";

describe("slugifyUsername", () => {
  it.each([
    ["Barack Obama", "barack-obama"],
    ["  Çağrı Şükrü İnce ", "cagri-sukru-ince"],
    ["José Ñúñez", "jose-nunez"],
    ["___", "member"],
    ["Al", "al-member"],
    ["a".repeat(80), "a".repeat(30)],
  ])("%s -> %s", (input, out) => {
    const slug = slugifyUsername(input);
    expect(slug).toBe(out);
    expect(isValidUsername(slug)).toBe(true);
  });
});

describe("normalizeLink", () => {
  it("adds https when no scheme was typed", () => expect(normalizeLink("example.com/x")).toBe("https://example.com/x"));
  it.each(["javascript:alert(1)", "data:text/html,hi", "ftp://example.com", "not a url", "https://user:pw@example.com", "intranet"])(
    "refuses %s",
    (v) => expect(normalizeLink(v)).toBeNull(),
  );
});

describe("kindsHeadline", () => {
  it("reads like the card", () => {
    expect(kindsHeadline(["movie", "book"])).toBe("A film and a book");
    expect(kindsHeadline(["movie", "book", "activity", "book"])).toBe("A film, a book and an activity");
  });
});

describe("pick text input", () => {
  it("trims, and turns blank optional text into null", () => {
    expect(pickCreateSchema.parse({ kind: "book", title: "  Dune  ", note: "   " })).toMatchObject({ title: "Dune", note: null });
  });
  it("refuses a non-https cover image and an unknown kind", () => {
    expect(pickCreateSchema.safeParse({ kind: "book", title: "x", image_url: "http://x.example/a.jpg" }).success).toBe(false);
    expect(pickCreateSchema.safeParse({ kind: "car", title: "x" }).success).toBe(false);
  });
});
