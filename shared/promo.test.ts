import { describe, expect, it } from "vitest";
import { PROMO, promoContent, type PromoSection } from "./promo.js";

const base = (over: Partial<PromoSection> = {}): PromoSection => ({
  ...PROMO,
  projects: [
    {
      id: "a",
      emoji: "A",
      title: "A",
      description: "",
      url: "https://a",
      visible: true,
    },
    {
      id: "b",
      emoji: "B",
      title: "B",
      description: "",
      url: "https://b",
      visible: false,
    },
    {
      id: "c",
      emoji: "C",
      title: "C",
      description: "",
      url: "https://c",
      visible: true,
    },
  ],
  kofi: { ...PROMO.kofi, visible: false },
  ...over,
});

describe("promoContent", () => {
  it("shows only the visible projects, in their order", () => {
    expect(
      promoContent(base())?.projects.map((p: { id: string }) => p.id),
    ).toEqual(["a", "c"]);
  });

  it("hides the whole section when it is switched off, whatever else is visible", () => {
    expect(
      promoContent(
        base({ visible: false, kofi: { ...PROMO.kofi, visible: true } }),
      ),
    ).toBeNull();
  });

  it("hides the section when no project and no Ko-fi card is left", () => {
    const none = base({
      projects: base().projects.map((p) => ({ ...p, visible: false })),
    });
    expect(promoContent(none)).toBeNull();
  });

  it("keeps the section for the Ko-fi card alone", () => {
    const kofiOnly = base({
      projects: [],
      kofi: { ...PROMO.kofi, visible: true },
    });
    expect(promoContent(kofiOnly)).toEqual({
      projects: [],
      kofi: kofiOnly.kofi,
    });
  });

  it("keeps the section for one project alone", () => {
    const one = base({
      projects: [
        {
          id: "x",
          emoji: "X",
          title: "X",
          description: "",
          url: "https://x",
          visible: true,
        },
      ],
    });
    expect(promoContent(one)?.kofi).toBeNull();
    expect(promoContent(one)?.projects).toHaveLength(1);
  });
});
