/**
 * HTTP layer: auth check, validate with the shared Zod schema, call a service,
 * map errors to status codes. No Directus calls here.
 */
import express, { type NextFunction, type Request, type Response, type Router } from "express";
import rateLimit from "express-rate-limit";
import { ZodError, type ZodTypeAny, type z } from "zod";
import { limitsFor } from "../shared/limits.js";
import {
  currentSeason,
  feedQuerySchema,
  linkPreviewRequestSchema,
  pickCreateSchema,
  pickUpdateSchema,
  profileUpdateSchema,
} from "../shared/schemas.js";
import type { AppConfig, AppStatus, MeResponse } from "../shared/types.js";
import { normalizeLink } from "../shared/text.js";
import type { createAuthHelpers } from "./auth.js";
import { SsrfError } from "./lib/security.js";
import type { Billing } from "./lib/stripe.js";
import { AppError, badRequest, notFound, unauthorized, unavailable } from "./services/errors.js";
import { assertUsernameAvailable, toMe, toPublicMember } from "./services/members.js";
import { shapeProfileUpdate } from "./services/payload.js";
import type { PickService } from "./services/picks.js";
import type { QuotaService } from "./services/quota.js";
import type { LinkPreview } from "../shared/types.js";
import type { Storage } from "./storage.js";

export interface RouteDeps {
  storage: Storage;
  picks: PickService;
  quota: QuotaService;
  billing: Billing;
  helpers: ReturnType<typeof createAuthHelpers>;
  linkPreview: (url: string) => Promise<LinkPreview>;
  rateLimits?: boolean;
}

type Handler = (req: Request, res: Response) => Promise<unknown>;
const wrap = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => {
  fn(req, res).catch(next);
};

function parse<S extends ZodTypeAny>(schema: S, value: unknown): z.infer<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw badRequest("Some fields need another look", result.error.flatten());
  return result.data;
}

export function buildRoutes(deps: RouteDeps): Router {
  const { storage, picks, quota, billing, helpers } = deps;
  const { isAuthenticated, getCurrentUser } = helpers;
  const router = express.Router();

  const limiter = (windowMs: number, limit: number) =>
    deps.rateLimits === false
      ? (_req: Request, _res: Response, next: NextFunction) => next()
      : rateLimit({
          windowMs,
          limit,
          standardHeaders: "draft-7",
          legacyHeaders: false,
          message: { error: "Too many requests — slow down a little", code: "rate_limited" },
        });
  const authLimiter = limiter(60_000, 60); // the JIT-upsert path and profile writes
  const paidApiLimiter = limiter(60_000, 10); // Stripe
  const fetchLimiter = limiter(60_000, 15); // server-side URL fetches

  async function requireMember(req: Request) {
    const member = await getCurrentUser(req);
    if (!member) throw unauthorized();
    return member;
  }

  /* ------------------------------------------------------------ status -- */

  router.get(
    "/app-status",
    wrap(async (_req, res) => {
      const checkedAt = new Date().toISOString();
      try {
        await storage.ping();
      } catch {
        const body: AppStatus = { status: "down", pendingMigration: [], directus: "unreachable", checkedAt };
        return res.status(503).json(body);
      }
      const pendingMigration = await storage.pendingMigration();
      const body: AppStatus = {
        status: pendingMigration.length ? "degraded" : "healthy",
        pendingMigration,
        directus: "ok",
        checkedAt,
      };
      res.set("cache-control", "no-store").json(body);
    }),
  );

  router.get("/config", (_req, res) => {
    const body: AppConfig = { billingEnabled: billing.enabled };
    res.json(body);
  });

  /* -------------------------------------------------------------- feed -- */

  router.get(
    "/feed",
    wrap(async (req, res) => {
      const q = parse(feedQuerySchema, req.query);
      res.json(await picks.feed(q.kind, q.page));
    }),
  );

  router.get(
    "/members/:username",
    wrap(async (req, res) => {
      const member = await storage.findMemberByUsername(String(req.params.username).toLowerCase());
      if (!member) throw notFound("No one by that name");
      const viewer = await getCurrentUser(req);
      res.json({ member: toPublicMember(member), picks: await picks.byMember(member, viewer) });
    }),
  );

  router.get(
    "/picks/:id",
    wrap(async (req, res) => {
      const viewer = await getCurrentUser(req);
      res.json(await picks.get(viewer, String(req.params.id)));
    }),
  );

  /* ---------------------------------------------------------------- me -- */

  router.get(
    "/me",
    authLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      const body: MeResponse = {
        member: toMe(member),
        limits: limitsFor(member.tier),
        usage: await quota.usage(member, currentSeason()),
      };
      res.json(body);
    }),
  );

  router.patch(
    "/me",
    authLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      const input = parse(profileUpdateSchema, req.body);
      if (input.username && input.username !== member.username) {
        await assertUsernameAvailable(storage, input.username, member.id);
      }
      const patch = shapeProfileUpdate(input);
      const updated = Object.keys(patch).length ? await storage.updateMember(member.id, patch) : member;
      res.json(toMe(updated));
    }),
  );

  router.get(
    "/me/picks",
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      res.json(await picks.byMember(member, member));
    }),
  );

  /* ------------------------------------------------------------- picks -- */

  router.post(
    "/picks",
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      const input = parse(pickCreateSchema, req.body);
      res.status(201).json(await picks.create(member, input));
    }),
  );

  router.patch(
    "/picks/:id",
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      const input = parse(pickUpdateSchema, req.body);
      res.json(await picks.update(member, String(req.params.id), input));
    }),
  );

  router.delete(
    "/picks/:id",
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      await picks.remove(member, String(req.params.id));
      res.status(204).end();
    }),
  );

  router.post(
    "/link-preview",
    fetchLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const { url } = parse(linkPreviewRequestSchema, req.body);
      const normalized = normalizeLink(url);
      if (!normalized) throw badRequest("Enter a valid web address");
      try {
        res.json(await deps.linkPreview(normalized));
      } catch (err) {
        if (err instanceof SsrfError) throw badRequest(err.message);
        throw new AppError(502, "preview_failed", "Couldn't read that page");
      }
    }),
  );

  /* ----------------------------------------------------------- billing -- */

  router.post(
    "/billing/checkout",
    paidApiLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      if (!billing.enabled) throw unavailable("Upgrades aren't open yet");
      const member = await requireMember(req);
      if (member.tier === "plus") throw badRequest("You're already on Plus");
      res.json({ url: await billing.checkoutUrl(member) });
    }),
  );

  router.post(
    "/billing/portal",
    paidApiLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      if (!billing.enabled) throw unavailable("Billing isn't available");
      const member = await requireMember(req);
      if (!member.stripe_customer_id) throw badRequest("No billing account yet");
      res.json({ url: await billing.portalUrl(member) });
    }),
  );

  router.use((_req, res) => {
    res.status(404).json({ error: "Not found", code: "not_found" });
  });

  return router;
}

/** Final error handler: AppError -> its status; anything else -> 500 without internals. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.message, code: err.code, details: err.details });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({ error: "Invalid request", code: "bad_request", details: err.flatten() });
  }
  if (err && typeof err === "object" && "type" in err && (err as { type?: string }).type === "entity.parse.failed") {
    return res.status(400).json({ error: "Malformed JSON", code: "bad_request" });
  }
  console.error("[api]", err);
  res.status(500).json({ error: "Something went wrong", code: "internal" });
}
