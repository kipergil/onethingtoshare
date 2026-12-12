/**
 * The Stripe webhook is the ONLY writer of a member's tier. Nothing else in the
 * codebase calls updateMember with a `tier` key.
 */
import type Stripe from "stripe";
import type { Tier } from "../../shared/enums.js";
import type { Storage } from "../storage.js";

const PAID_STATUSES = new Set<Stripe.Subscription.Status>(["active", "trialing", "past_due"]);

export function tierForSubscription(status: Stripe.Subscription.Status): Tier {
  return PAID_STATUSES.has(status) ? "plus" : "free";
}

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : v?.id ?? null);

export async function applyStripeEvent(
  storage: Pick<Storage, "findMemberById" | "findMemberByStripeCustomer" | "updateMember">,
  event: Stripe.Event,
): Promise<"applied" | "ignored"> {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      if (session.mode !== "subscription") return "ignored";
      const memberId = session.client_reference_id;
      const customer = idOf(session.customer);
      if (!memberId || !customer) return "ignored";
      const member = await storage.findMemberById(memberId);
      if (!member) return "ignored";
      await storage.updateMember(member.id, { tier: "plus", stripe_customer_id: customer });
      return "applied";
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = event.data.object;
      const customer = idOf(sub.customer);
      if (!customer) return "ignored";
      const member = await storage.findMemberByStripeCustomer(customer);
      if (!member) return "ignored";
      const tier: Tier = event.type === "customer.subscription.deleted" ? "free" : tierForSubscription(sub.status);
      if (tier !== member.tier) await storage.updateMember(member.id, { tier });
      return "applied";
    }
    default:
      return "ignored";
  }
}
