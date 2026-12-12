import { describe, expect, it } from "vitest";
import { TIERS } from "./enums.js";
import { LIMITS } from "./limits.js";
import { PRICING } from "./pricing.js";

/** The pricing page may not promise what the gate does not allow. */
describe("pricing copy vs enforced limits", () => {
  it("has exactly one plan per tier", () => {
    expect(PRICING.map((p) => p.tier).sort()).toEqual([...TIERS].sort());
  });

  for (const plan of PRICING) {
    describe(plan.name, () => {
      for (const feature of plan.features.filter((f) => f.backedBy)) {
        it(`"${feature.label}" matches limits.${feature.backedBy!.key}`, () => {
          const enforced = LIMITS[plan.tier][feature.backedBy!.key];
          expect(feature.backedBy!.value).toBe(enforced);
          if (typeof enforced === "number") expect(feature.label).toMatch(new RegExp(`\\b${enforced}\\b`));
        });
      }

      it("mentions every enabled feature flag, and none that are off", () => {
        const flags = Object.entries(LIMITS[plan.tier]).filter(([, v]) => typeof v === "boolean");
        for (const [key, on] of flags) {
          const promised = plan.features.some((f) => f.backedBy?.key === key && f.backedBy.value === true);
          expect(promised, `${plan.tier}.${key}`).toBe(on);
        }
      });

      it("states every numeric limit", () => {
        const numeric = Object.entries(LIMITS[plan.tier]).filter(([, v]) => typeof v === "number").map(([k]) => k);
        expect(plan.features.map((f) => f.backedBy?.key).filter(Boolean).sort()).toEqual(
          expect.arrayContaining(numeric.sort()),
        );
      });
    });
  }
});
