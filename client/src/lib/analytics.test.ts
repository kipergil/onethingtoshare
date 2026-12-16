import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CONSENT_KEY,
  cleanParams,
  initAnalytics,
  listEvent,
  pagePath,
  searchTerm,
  setConsent,
  track,
} from "./analytics";

describe("search terms", () => {
  it("are counted the same however they were typed", () => {
    expect(searchTerm("  Sucuk   Kahvaltı ")).toBe("sucuk kahvaltı");
    expect(searchTerm("İSKENDER")).toBe("iskender");
    expect(searchTerm(undefined)).toBe("");
  });
});

describe("listEvent", () => {
  it("reports typed words as a search, with the results count", () => {
    const ev = listEvent(
      "feed",
      { q: " Simit ", filters: ["place:bakery"], sort: "best" },
      0,
    );
    expect(ev?.name).toBe("search");
    expect(ev?.params).toMatchObject({
      search_term: "simit",
      filters: "place:bakery",
      results: 0,
      no_results: true,
      where: "feed",
    });
  });

  it("reports types or flags without words as a filter", () => {
    const ev = listEvent("feed", { q: "", filters: ["recipe"], img: true }, 12);
    expect(ev?.name).toBe("filter");
    expect(ev?.params.search_term).toBeUndefined();
    expect(ev?.params.flags).toBe("with_image");
  });

  it("reports nothing for the plain list", () => {
    expect(listEvent("feed", { q: "  ", filters: [] }, 2700)).toBeNull();
  });

  it("gives the same query the same key, whatever the order of its filters", () => {
    const a = listEvent("feed", { q: "x", filters: ["a", "b"] }, 1)!;
    const b = listEvent("feed", { q: "X", filters: ["b", "a"] }, 5)!;
    expect(a.key).toBe(b.key);
  });
});

describe("pagePath", () => {
  it("leaves a member's name out of profile addresses", () => {
    expect(pagePath("/u/kipergil")).toBe("/u/:username");
    expect(pagePath("/p/123")).toBe("/p/123");
  });
});

describe("cleanParams", () => {
  it("drops empty values and keeps text within GA's limit", () => {
    expect(
      cleanParams({
        a: "",
        b: null,
        c: undefined,
        d: 0,
        e: false,
        f: "x".repeat(150),
      }),
    ).toEqual({ d: 0, e: false, f: "x".repeat(100) });
  });
});

describe("consent", () => {
  beforeEach(() => {
    localStorage.clear();
    document.head.innerHTML = "";
    delete window.gtag;
    window.dataLayer = [];
  });
  afterEach(() => vi.restoreAllMocks());

  it("starts with storage denied, then records the visitor's choice", () => {
    initAnalytics("G-TEST");
    const calls = window.dataLayer!.map((a) =>
      Array.from(a as ArrayLike<unknown>),
    );
    expect(calls[0]).toEqual([
      "consent",
      "default",
      expect.objectContaining({
        analytics_storage: "denied",
        ad_storage: "denied",
      }),
    ]);
    expect(
      document.head.querySelector("script")?.getAttribute("src"),
    ).toContain("id=G-TEST");

    setConsent("granted");
    expect(localStorage.getItem(CONSENT_KEY)).toBe("granted");
    const last = Array.from(window.dataLayer!.at(-1) as ArrayLike<unknown>);
    expect(last).toEqual([
      "consent",
      "update",
      { analytics_storage: "granted" },
    ]);

    track("search", { search_term: "simit", empty: "" });
    expect(Array.from(window.dataLayer!.at(-1) as ArrayLike<unknown>)).toEqual([
      "event",
      "search",
      { search_term: "simit" },
    ]);
  });
});

describe("with Tag Manager", () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
    document.head.innerHTML = "";
    delete window.gtag;
    window.dataLayer = [];
  });

  it("loads the container after consent, and doesn't carry one event's details into the next", async () => {
    const a = await import("./analytics");
    a.initAnalytics("GTM-TEST");
    const first = Array.from(window.dataLayer![0] as ArrayLike<unknown>);
    expect(first.slice(0, 2)).toEqual(["consent", "default"]);
    expect(document.head.querySelector("script")?.getAttribute("src")).toBe(
      "https://www.googletagmanager.com/gtm.js?id=GTM-TEST",
    );

    a.track("search", { search_term: "simit", results: 3 });
    a.track("like", { item_id: "p1" });
    expect(window.dataLayer!.at(-2)).toEqual({
      event: "search",
      search_term: "simit",
      results: 3,
    });
    expect(window.dataLayer!.at(-1)).toEqual({
      event: "like",
      item_id: "p1",
      search_term: undefined,
      results: undefined,
    });
  });
});
