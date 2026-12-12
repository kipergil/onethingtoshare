import express, { type Router } from "express";
import type { Billing } from "../lib/stripe.js";
import { applyStripeEvent } from "../services/billing.js";
import type { Storage } from "../storage.js";

/** Mounted BEFORE the JSON body parser: signature verification needs the raw bytes. */
export function stripeWebhookRouter(opts: { storage: Storage; billing: Billing }): Router {
  const router = express.Router();
  router.post("/", express.raw({ type: "*/*", limit: "1mb" }), async (req, res) => {
    let event;
    try {
      event = opts.billing.constructEvent(req.body as Buffer, String(req.header("stripe-signature") ?? ""));
    } catch {
      return res.status(400).json({ error: "Invalid signature", code: "bad_signature" });
    }
    try {
      const result = await applyStripeEvent(opts.storage, event);
      res.json({ received: true, result });
    } catch (err) {
      console.error("[stripe webhook]", err);
      res.status(500).json({ error: "Webhook handling failed", code: "webhook_failed" });
    }
  });
  return router;
}
