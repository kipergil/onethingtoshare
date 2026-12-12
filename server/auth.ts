/**
 * The two auth helpers. Routes use nothing else.
 *  - isAuthenticated: 401s anonymous requests.
 *  - getCurrentUser: resolves the session to the stored member row (or null),
 *    upserting just-in-time when the Clerk webhook has not landed yet.
 */
import type { Request, RequestHandler } from "express";
import type { AuthAdapter } from "./lib/clerk.js";
import { upsertFromIdentity, type IdentityLookup } from "./services/members.js";
import type { MemberRow, Storage } from "./storage.js";

const CACHE = Symbol("currentUser");
type WithCache = Request & { [CACHE]?: Promise<MemberRow | null> };

export function createAuthHelpers(deps: { auth: AuthAdapter; storage: Storage; identity?: IdentityLookup }) {
  const isAuthenticated: RequestHandler = (req, res, next) => {
    if (!deps.auth.userId(req)) {
      res.status(401).json({ error: "Sign in to continue", code: "unauthorized" });
      return;
    }
    next();
  };

  function getCurrentUser(req: Request): Promise<MemberRow | null> {
    const r = req as WithCache;
    if (!r[CACHE]) {
      r[CACHE] = (async () => {
        const userId = deps.auth.userId(req);
        if (!userId) return null;
        const existing = await deps.storage.findMemberByExternalId(userId);
        if (existing) return existing;
        const profile = deps.identity
          ? await deps.identity(userId).catch(() => ({ externalId: userId }))
          : { externalId: userId };
        return upsertFromIdentity(deps.storage, profile);
      })();
    }
    return r[CACHE]!;
  }

  return { isAuthenticated, getCurrentUser };
}
