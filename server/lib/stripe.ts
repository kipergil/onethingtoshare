import Stripe from "stripe";
import type { MemberRow } from "../storage.js";

export interface Billing {
  enabled: boolean;
  checkoutUrl(member: MemberRow): Promise<string>;
  portalUrl(member: MemberRow): Promise<string>;
  /** Verifies the Stripe-Signature header against the raw body. Throws on mismatch. */
  constructEvent(rawBody: Buffer, signature: string): Stripe.Event;
}

export function createBilling(opts: {
  secretKey?: string;
  webhookSecret?: string;
  pricePlus?: string;
  appUrl: string;
}): Billing {
  const stripe = opts.secretKey ? new Stripe(opts.secretKey) : null;
  const enabled = !!(stripe && opts.pricePlus);
  const need = () => {
    if (!stripe || !opts.pricePlus) throw new Error("Billing is not configured");
    return stripe;
  };
  return {
    enabled,
    async checkoutUrl(member) {
      const session = await need().checkout.sessions.create({
        mode: "subscription",
        line_items: [{ price: opts.pricePlus!, quantity: 1 }],
        client_reference_id: member.id,
        ...(member.stripe_customer_id ? { customer: member.stripe_customer_id } : {}),
        metadata: { member_id: member.id },
        subscription_data: { metadata: { member_id: member.id } },
        success_url: `${opts.appUrl}/settings?billing=success`,
        cancel_url: `${opts.appUrl}/pricing?billing=cancelled`,
      });
      if (!session.url) throw new Error("Stripe returned no checkout URL");
      return session.url;
    },
    async portalUrl(member) {
      if (!member.stripe_customer_id) throw new Error("No billing account yet");
      const session = await need().billingPortal.sessions.create({
        customer: member.stripe_customer_id,
        return_url: `${opts.appUrl}/settings`,
      });
      return session.url;
    },
    constructEvent(rawBody, signature) {
      if (!opts.webhookSecret) throw new Error("Stripe webhook secret is not configured");
      // constructEvent is pure HMAC verification; it needs no live API key.
      return (stripe ?? new Stripe("sk_unused")).webhooks.constructEvent(rawBody, signature, opts.webhookSecret);
    },
  };
}
