import type { Tier } from "./enums.js";
import type { TierLimits } from "./limits.js";

/**
 * Marketing copy for the pricing page. Every line that makes a promise names
 * the limit it is backed by; shared/limits-pricing.test.ts checks that the
 * promise and the gate agree.
 */
export interface PricingFeature {
  label: string;
  backedBy?: { key: keyof TierLimits; value: TierLimits[keyof TierLimits] };
}

export interface PricingPlan {
  tier: Tier;
  name: string;
  price: string;
  cadence: string;
  blurb: string;
  features: PricingFeature[];
}

export const PRICING: PricingPlan[] = [
  {
    tier: "free",
    name: "Free",
    price: "$0",
    cadence: "forever",
    blurb: "The whole idea: one thing per kind, every year.",
    features: [
      { label: "1 pick per kind each season", backedBy: { key: "picksPerKindPerSeason", value: 1 } },
      { label: "Up to 10 new picks a day", backedBy: { key: "picksPerDay", value: 10 } },
      { label: "Public profile and feed" },
    ],
  },
  {
    tier: "plus",
    name: "Plus",
    price: "$3",
    cadence: "per month",
    blurb: "For people who can't stop at one.",
    features: [
      { label: "Up to 5 picks per kind each season", backedBy: { key: "picksPerKindPerSeason", value: 5 } },
      { label: "Up to 50 new picks a day", backedBy: { key: "picksPerDay", value: 50 } },
      { label: "Private drafts", backedBy: { key: "drafts", value: true } },
      { label: "Public profile and feed" },
    ],
  },
];
