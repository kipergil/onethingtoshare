import { describe, expect, it } from "vitest";
import { PICK_KINDS } from "@shared/enums";
import { HOME_WORD, TICKER_WORDS, tickerSequence } from "./brand-ticker";

describe("tickerSequence", () => {
  it("comes back to 'Thing' before every few type words", () => {
    expect(tickerSequence(["Product", "Place", "Recipe", "Service", "Gadget"])).toEqual([
      HOME_WORD, "Product", "Place", "Recipe", HOME_WORD, "Service", "Gadget",
    ]);
  });
  it("has a short word for every type", () => {
    for (const k of PICK_KINDS) expect(TICKER_WORDS[k]).toMatch(/^[A-Z][a-z]{2,7}$/);
  });
});
