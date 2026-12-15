import { describe, expect, it } from "vitest";
import { checkTranslations } from "./translate.js";

describe("checkTranslations", () => {
  const asked = [
    { id: "a", kind: "place", title: "Çiya Sofrası", note: "Kebapları muhteşem" },
    { id: "b", kind: "book", title: "Dune", note: null },
  ];
  it("keeps answers for the picks asked about, with a note only where the pick has one", () => {
    const got = checkTranslations(
      {
        items: [
          { id: "a", title_tr: "Çiya Sofrası", title_en: "Çiya Sofrası", note_tr: "Kebapları muhteşem", note_en: "The kebabs are superb" },
          { id: "b", title_tr: "Dune", title_en: "Dune", note_tr: "Uydurma", note_en: "Made up" },
          { id: "zzz", title_tr: "x", title_en: "x", note_tr: null, note_en: null },
          { id: "a", title_tr: "again", title_en: "again", note_tr: null, note_en: null },
          { id: "b", title_tr: "", title_en: "Dune", note_tr: null, note_en: null },
        ],
      },
      asked,
    );
    expect(got).toEqual([
      { id: "a", title_tr: "Çiya Sofrası", title_en: "Çiya Sofrası", note_tr: "Kebapları muhteşem", note_en: "The kebabs are superb" },
      { id: "b", title_tr: "Dune", title_en: "Dune", note_tr: null, note_en: null },
    ]);
  });
  it("gives nothing for a malformed answer", () => {
    expect(checkTranslations(null, asked)).toEqual([]);
    expect(checkTranslations({ items: "no" }, asked)).toEqual([]);
  });
});
