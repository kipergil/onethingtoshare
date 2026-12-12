import express, { type Router } from "express";
import { Webhook } from "svix";
import { profileFromClerkUser, type ClerkUserLike } from "../lib/clerk.js";
import { upsertFromIdentity } from "../services/members.js";
import type { Storage } from "../storage.js";

interface ClerkEvent {
  type: string;
  data: ClerkUserLike & { deleted?: boolean };
}

/** Mounted BEFORE the JSON body parser: signature verification needs the raw bytes. */
export function clerkWebhookRouter(opts: { storage: Storage; signingSecret?: string }): Router {
  const router = express.Router();
  router.post("/", express.raw({ type: "*/*", limit: "1mb" }), async (req, res) => {
    if (!opts.signingSecret) return res.status(503).json({ error: "Clerk webhook is not configured", code: "unavailable" });
    let event: ClerkEvent;
    try {
      event = new Webhook(opts.signingSecret).verify(req.body as Buffer, {
        "svix-id": String(req.header("svix-id") ?? ""),
        "svix-timestamp": String(req.header("svix-timestamp") ?? ""),
        "svix-signature": String(req.header("svix-signature") ?? ""),
      }) as ClerkEvent;
    } catch {
      return res.status(400).json({ error: "Invalid signature", code: "bad_signature" });
    }
    try {
      if (event.type === "user.created" || event.type === "user.updated") {
        await upsertFromIdentity(opts.storage, profileFromClerkUser(event.data));
      } else if (event.type === "user.deleted" && event.data.id) {
        const member = await opts.storage.findMemberByExternalId(event.data.id);
        if (member) {
          for (;;) {
            const picks = await opts.storage.listPicks({ memberId: member.id, limit: 100 });
            if (picks.length === 0) break;
            for (const p of picks) await opts.storage.deletePick(p.id);
          }
          await opts.storage.deleteMember(member.id);
        }
      }
      res.json({ ok: true });
    } catch (err) {
      console.error("[clerk webhook]", err);
      res.status(500).json({ error: "Sync failed", code: "sync_failed" });
    }
  });
  return router;
}
