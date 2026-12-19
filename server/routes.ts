/**
 * HTTP layer: auth check, validate with the shared Zod schema, call a service,
 * map errors to status codes. No Directus calls here.
 */
import express, { type NextFunction, type Request, type Response, type Router } from "express";
import rateLimit from "express-rate-limit";
import { ZodError, type ZodTypeAny, type z } from "zod";
import { IMAGE_WIDTHS, MAX_IMAGE_BYTES, sniffImageType } from "../shared/images.js";
import { myOneUpdateSchema,
  changeListQuerySchema,
  changeRequestCreateSchema,
  removalRequestSchema,
  changeReviewSchema,
  memberListQuerySchema,
  memberRoleUpdateSchema,
  commentCreateSchema,
  feedQuerySchema,
  myPicksQuerySchema,
  profileQuerySchema,
  collectionPicksQuerySchema,
  discoverQuerySchema,
  linkPreviewRequestSchema,
  pickCreateSchema,
  pickUpdateSchema,
  profileUpdateSchema,
} from "../shared/schemas.js";
import type { AppStatus, MeResponse, UploadedImage } from "../shared/types.js";
import { normalizeLink } from "../shared/text.js";
import { isFeedSort } from "../shared/enums.js";
import type { createAuthHelpers } from "./auth.js";
import { SsrfError } from "./lib/security.js";
import { AppError, badRequest, notFound, unauthorized } from "./services/errors.js";
import { assertUsernameAvailable, toMe, toPublicMember } from "./services/members.js";
import { shapeProfileUpdate } from "./services/payload.js";
import type { PickService } from "./services/picks.js";
import type { LinkPreview } from "../shared/types.js";
import { COLLECTIONS, type Storage } from "./storage.js";
import { PICK_KINDS } from "../shared/enums.js";
import { STATIC_PATHS, robotsTxt, sitemapXml, type SitemapEntry } from "./lib/sitemap.js";
import type { MessageReader, ReaderImage } from "./lib/anthropic.js";

/** Wide enough to read a pack or a caption, small enough to keep the model call quick. */
const READER_IMAGE_WIDTH = 1280;

/** "More like this" of a published pick: a minute in the browser, five on the CDN, ten more stale while it refreshes. */
export const SIMILAR_CACHE_CONTROL = "public, max-age=60, s-maxage=300, stale-while-revalidate=600";
/** Collections change rarely: the CDN keeps serving the last copy (refreshing it behind the scenes) for a day. */
export const COLLECTIONS_CACHE_CONTROL = "public, max-age=60, s-maxage=300, stale-while-revalidate=86400";
import { shareDraftRequestSchema } from "../shared/share.js";
import { feedbackRecord, feedbackSchema } from "../shared/feedback.js";
import { coverLookupRequestSchema } from "../shared/covers.js";
import type { CoverFinder } from "./lib/covers.js";
import { draftFromShare } from "./services/share.js";
import { createSocialService } from "./services/social.js";
import { createChangeRequestService } from "./services/change-requests.js";
import { createCollectionService } from "./services/collections.js";

export interface RouteDeps {
  storage: Storage;
  picks: PickService;
  helpers: ReturnType<typeof createAuthHelpers>;
  linkPreview: (url: string) => Promise<LinkPreview>;
  reader?: MessageReader;
  findCover?: CoverFinder;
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
  const { storage, picks, helpers } = deps;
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
  const fetchLimiter = limiter(60_000, 15); // server-side URL fetches
  const writeLimiter = limiter(60_000, 30); // creating and editing picks: abuse protection, not a plan limit
  const uploadLimiter = limiter(10 * 60_000, 30); // image uploads
  const aiLimiter = limiter(10 * 60_000, 30); // reads a page AND calls a paid model
  const likeLimiter = limiter(60_000, 60); // like / unlike taps
  const commentLimiter = limiter(10 * 60_000, 20); // comments: spam protection
  const suggestLimiter = limiter(10 * 60_000, 20); // suggested changes: spam protection
  const feedbackLimiter = limiter(60 * 60_000, 10); // the feedback widget: anyone may send, so keep it tight
  const social = createSocialService(storage);
  const changes = createChangeRequestService(storage, picks);
  const collections = createCollectionService(storage, picks);

  /** One of the member's own uploads, resized for a model to read. Null when it isn't theirs. */
  async function readOwnImage(id: string, memberId: string): Promise<ReaderImage | null> {
    const stored = await storage.getImage(id);
    if (!stored || stored.ownerId !== memberId) return null;
    const image = await storage.readImage(id, READER_IMAGE_WIDTH);
    if (!image) return null;
    const bytes = Buffer.from(await new Response(image.body).arrayBuffer());
    const type = sniffImageType(bytes);
    if (!type || bytes.length > MAX_IMAGE_BYTES * 2) return null;
    return { mediaType: type, data: bytes.toString("base64") };
  }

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

  /* -------------------------------------------------------------- feed -- */

  router.get(
    "/feed",
    wrap(async (req, res) => {
      const q = parse(feedQuerySchema, req.query);
      const viewer = await getCurrentUser(req);
      // The answer depends on who asks: never cached as public.
      res
        .set("cache-control", "private, no-store")
        .json(await picks.feed(q.kind, q.page, q.category, q.show, q.top === "1", { text: q.q, hasImage: q.img === "1", hasLink: q.link === "1" }, q.sort, !viewer));
    }),
  );

  // Collections (Seçkiler): what each one is, for everyone; its picks, for members only.
  router.get(
    "/collections",
    wrap(async (_req, res) => {
      const body = { collections: await collections.list() };
      res.set("cache-control", COLLECTIONS_CACHE_CONTROL).json(body);
    }),
  );

  router.get(
    "/collections/:slug",
    wrap(async (req, res) => {
      // Awaited first, so a 404 is never cached as public.
      const body = await collections.detail(String(req.params.slug));
      res.set("cache-control", COLLECTIONS_CACHE_CONTROL).json(body);
    }),
  );

  router.get(
    "/collections/:slug/picks",
    isAuthenticated,
    wrap(async (req, res) => {
      const q = parse(collectionPicksQuerySchema, req.query);
      const body = await collections.picks(String(req.params.slug), q.page, {
        q: q.q || undefined,
        types: q.types ? q.types.split(",").filter(Boolean) : undefined,
        img: q.img === "1",
        link: q.link === "1",
        sort: q.sort,
      });
      res.set("cache-control", "private, no-store").json(body);
    }),
  );

  router.get(
    "/feed/sections",
    wrap(async (_req, res) => {
      // The same for everyone, so cached like "More like this".
      res.set("cache-control", SIMILAR_CACHE_CONTROL).json(await picks.sections());
    }),
  );

  router.get(
    "/members/:username",
    wrap(async (req, res) => {
      const member = await storage.findMemberByUsername(String(req.params.username).toLowerCase());
      if (!member) throw notFound("No one by that name");
      const viewer = await getCurrentUser(req);
      const { page } = parse(profileQuerySchema, req.query);
      res.json({ member: toPublicMember(member), ...(await picks.profile(member, viewer, page)) });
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
      const body: MeResponse = { member: toMe(member) };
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
      res.set("cache-control", "no-store").json(await picks.mine(member, parse(myPicksQuerySchema, req.query)));
    }),
  );

  /* ------------------------------------------------------------- picks -- */

  /* ---------------------------------------------- likes and comments -- */

  router.get(
    "/me/favorites",
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      const { page } = parse(profileQuerySchema, req.query);
      res.set("cache-control", "no-store").json(await social.favorites(member, page));
    }),
  );

  router.get(
    "/discover",
    wrap(async (req, res) => {
      const q = parse(discoverQuerySchema, req.query);
      // Signed out: a first look at a few cards; signed in: the member's own deck.
      const member = await getCurrentUser(req);
      res.set("cache-control", "private, no-store").json(member ? await social.discover(member, q.kind) : await social.discoverPreview(q.kind));
    }),
  );

  router.get(
    "/picks/:id/social",
    wrap(async (req, res) => {
      const viewer = await getCurrentUser(req);
      res.set("cache-control", "no-store").json(await social.get(viewer, String(req.params.id)));
    }),
  );

  router.put(
    "/picks/:id/like",
    likeLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      res.json(await social.like(member, String(req.params.id)));
    }),
  );

  router.delete(
    "/picks/:id/like",
    likeLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      res.json(await social.unlike(member, String(req.params.id)));
    }),
  );

  router.put(
    "/picks/:id/dislike",
    likeLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      res.json(await social.dislike(member, String(req.params.id)));
    }),
  );

  router.delete(
    "/picks/:id/dislike",
    likeLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      res.json(await social.undislike(member, String(req.params.id)));
    }),
  );

  router.get(
    "/picks/:id/adjacent",
    wrap(async (req, res) => {
      const viewer = await getCurrentUser(req);
      const category = typeof req.query.category === "string" ? req.query.category.slice(0, 64) : null;
      const order = isFeedSort(req.query.sort) ? req.query.sort : undefined;
      res.json(await picks.adjacent(viewer, String(req.params.id), category, order));
    }),
  );

  router.get(
    "/picks/:id/similar",
    wrap(async (req, res) => {
      const viewer = await getCurrentUser(req);
      const { body, shared } = await picks.similar(viewer, String(req.params.id));
      // A published pick's list is the same for everyone: the browser keeps it a minute, the CDN
      // five, then serves the old one for up to ten more while it fetches a fresh one.
      if (shared) res.set("cache-control", SIMILAR_CACHE_CONTROL);
      else res.set("cache-control", "private, no-store");
      res.json(body);
    }),
  );

  router.post(
    "/picks/:id/comments",
    commentLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      const input = parse(commentCreateSchema, req.body);
      res.status(201).json(await social.comment(member, String(req.params.id), input));
    }),
  );

  // Suggested changes: anyone signed in suggests; the owner, an editor or an admin reviews.
  router.post(
    "/picks/:id/changes",
    suggestLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      // The fields first, so a form gets its errors per field ("title"), not under "changes".
      parse(changeRequestCreateSchema.shape.changes, (req.body as { changes?: unknown } | undefined)?.changes ?? {});
      const input = parse(changeRequestCreateSchema, req.body);
      res.status(201).json(await changes.create(member, String(req.params.id), input));
    }),
  );

  router.post(
    "/picks/:id/removal",
    suggestLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      const input = parse(removalRequestSchema, req.body);
      res.status(201).json(await changes.requestRemoval(member, String(req.params.id), input));
    }),
  );

  router.get(
    "/changes",
    authLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      const q = parse(changeListQuerySchema, req.query);
      const pick = typeof req.query.pick === "string" && req.query.pick ? req.query.pick : undefined;
      res.json(await changes.list(member, q.scope, q.status, q.page, pick));
    }),
  );

  router.post(
    "/changes/:id/review",
    writeLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      const input = parse(changeReviewSchema, req.body);
      res.json(await changes.review(member, String(req.params.id), input));
    }),
  );

  // Roles: admins only.
  router.get(
    "/admin/members",
    authLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      const q = parse(memberListQuerySchema, req.query);
      res.json({ members: await changes.listMembers(member, q.q, q.staff === "1") });
    }),
  );

  router.patch(
    "/admin/members/:id",
    authLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      const { role } = parse(memberRoleUpdateSchema, req.body);
      res.json(await changes.setRole(member, String(req.params.id), role));
    }),
  );

  router.delete(
    "/comments/:id",
    likeLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      await social.deleteComment(member, String(req.params.id));
      res.status(204).end();
    }),
  );

  router.post(
    "/picks",
    writeLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      const input = parse(pickCreateSchema, req.body);
      res.status(201).json(await picks.create(member, input));
    }),
  );

  router.put(
    "/picks/:id/my-one",
    writeLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      const input = parse(myOneUpdateSchema, req.body);
      res.json(await picks.setMyOne(member, String(req.params.id), input.slots));
    }),
  );

  router.patch(
    "/picks/:id",
    writeLimiter,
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

  // The feedback widget (kipergil.github.io/feedback) posts here as <data-endpoint>/items/feedback.
  // Anyone may send; the server checks the message, fixes the app name and forwards it to the
  // shared Directus collection, so the browser never talks to Directus.
  router.post(
    "/feedback/items/feedback",
    feedbackLimiter,
    wrap(async (req, res) => {
      const input = parse(feedbackSchema, req.body);
      try {
        await storage.sendFeedback(feedbackRecord(input, req.hostname));
      } catch (err) {
        console.warn("[feedback] not sent:", err instanceof Error ? err.message : err);
        throw new AppError(502, "feedback_failed", "Couldn't send that just now");
      }
      res.status(204).end();
    }),
  );

  // A forwarded message -> a draft for the member to review. Nothing is saved here.
  router.post(
    "/share/draft",
    aiLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const member = await requireMember(req);
      const input = parse(shareDraftRequestSchema, req.body);
      res.json(
        await draftFromShare(input, {
          linkPreview: deps.linkPreview,
          reader: deps.reader,
          loadImage: (id) => readOwnImage(id, member.id),
          discardImage: (id) => storage.deleteImage(id),
          findCover: deps.findCover,
        }),
      );
    }),
  );

  // A catalogue cover for what the member typed: { cover: null } when nothing matches.
  router.post(
    "/covers/find",
    fetchLimiter,
    isAuthenticated,
    wrap(async (req, res) => {
      const query = parse(coverLookupRequestSchema, req.body);
      res.json({ cover: deps.findCover ? await deps.findCover(query) : null });
    }),
  );

  /* ------------------------------------------------------------ images -- */

  // The body is the raw image: its type is decided by its bytes, never by a filename or header.
  router.post(
    "/uploads",
    uploadLimiter,
    isAuthenticated,
    express.raw({ type: () => true, limit: MAX_IMAGE_BYTES }),
    wrap(async (req, res) => {
      const member = await requireMember(req);
      const bytes = Buffer.isBuffer(req.body) ? new Uint8Array(req.body) : new Uint8Array();
      if (bytes.length === 0) throw badRequest("Choose an image to upload");
      const type = sniffImageType(bytes);
      if (!type) throw badRequest("Use a JPEG, PNG, WebP or GIF image");
      const body: UploadedImage = { id: await storage.uploadImage(bytes, type, member.id) };
      res.status(201).json(body);
    }),
  );

  router.get(
    "/images/:id",
    wrap(async (req, res) => {
      const id = String(req.params.id);
      if (!/^[0-9a-f-]{36}$/i.test(id)) throw notFound("No such image");
      const requested = Number(req.query.w);
      // Only a few widths, so arbitrary sizes can't fill Directus's transform cache.
      const width = IMAGE_WIDTHS.find((w) => w >= requested) ?? (req.query.w ? IMAGE_WIDTHS.at(-1) : undefined);
      const image = await storage.readImage(id, width);
      if (!image) throw notFound("No such image");
      res.set({
        "content-type": image.contentType,
        // File ids never change content, so browsers and the CDN can keep them.
        "cache-control": "public, max-age=31536000, s-maxage=31536000, immutable",
        "x-content-type-options": "nosniff",
        ...(image.contentLength ? { "content-length": image.contentLength } : {}),
      });
      const reader = image.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(value);
      }
      res.end();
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

/** Search engines: robots.txt and a sitemap of every public page, pick and collection. Mounted at the site root. */
export function buildSeoRoutes(deps: { storage: Storage; appUrl: string }): Router {
  const router = express.Router();
  // An hour at the CDN; a stale copy is fine for a day while the next one is built.
  const cache = "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400";

  router.get("/robots.txt", (_req, res) => {
    res.set("Cache-Control", cache).type("text/plain").send(robotsTxt(deps.appUrl));
  });

  router.get("/sitemap.xml", async (_req, res, next) => {
    try {
      const [picks, collections] = await Promise.all([
        deps.storage.listPickStamps(),
        deps.storage.hasCollection(COLLECTIONS.collections).then((has) => (has ? deps.storage.listCollections() : [])),
      ]);
      const entries: SitemapEntry[] = [
        ...STATIC_PATHS.map((path) => ({ path })),
        ...PICK_KINDS.map((kind) => ({ path: `/kind/${kind}` })),
        ...collections.map((c) => ({ path: `/collections/${encodeURIComponent(c.slug)}`, lastmod: c.date_created })),
        ...picks.map((p) => ({ path: `/p/${encodeURIComponent(p.id)}`, lastmod: p.date_updated ?? p.date_created })),
      ];
      res.set("Cache-Control", cache).type("application/xml").send(sitemapXml(deps.appUrl, entries));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
