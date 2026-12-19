/**
 * Builds the Express app. No listen(): server/index.ts (local) and api/index.ts
 * (Vercel) own that. Dependencies are injectable so tests can stand up the real
 * app against a fake Directus and a fake identity.
 */
import express, { type Express } from "express";
import helmet from "helmet";
import { createAuthHelpers } from "./auth.js";
import { clerkAuthAdapter, clerkIdentityLookup, type AuthAdapter } from "./lib/clerk.js";
import { readEnv, type ServerEnv } from "./lib/env.js";
import { createMessageReader, type MessageReader } from "./lib/anthropic.js";
import { createTranslator, type Translator } from "./lib/translate.js";
import { fetchLinkPreview } from "./lib/link-preview.js";
import { buildCspDirectives, clerkFrontendApiFromKey } from "./lib/security.js";
import { buildRoutes, buildSeoRoutes, errorHandler } from "./routes.js";
import type { IdentityLookup } from "./services/members.js";
import { createCoverFinder, type CoverFinder } from "./lib/covers.js";
import { createPickService } from "./services/picks.js";
import { createStorage, type Storage } from "./storage.js";
import { clerkWebhookRouter } from "./webhooks/clerk.js";
import type { LinkPreview } from "../shared/types.js";

export interface AppDeps {
  env?: ServerEnv;
  storage?: Storage;
  auth?: AuthAdapter;
  identity?: IdentityLookup;
  linkPreview?: (url: string) => Promise<LinkPreview>;
  /** Reads forwarded messages; null turns the AI step off. Defaults to Claude when ANTHROPIC_API_KEY is set. */
  reader?: MessageReader | null;
  /** Translates titles and notes (Turkish ⇄ English) when a pick is saved; null turns it off. */
  translator?: Translator | null;
  /** Looks covers up in public catalogues; null turns it off. */
  coverFinder?: CoverFinder | null;
  rateLimits?: boolean;
}

const anonymousAuth: AuthAdapter = { userId: () => null };

export function createApp(deps: AppDeps = {}): Express {
  const env = deps.env ?? readEnv();
  const dev = env.nodeEnv !== "production";

  const storage =
    deps.storage ?? createStorage({ url: env.directusUrl, token: env.directusServiceToken });

  let auth = deps.auth;
  if (!auth) {
    if (env.clerkPublishableKey && env.clerkSecretKey) {
      auth = clerkAuthAdapter({ publishableKey: env.clerkPublishableKey, secretKey: env.clerkSecretKey });
    } else {
      console.warn("[app] Clerk keys missing: every request is treated as signed out");
      auth = anonymousAuth;
    }
  }
  const identity = deps.identity ?? (env.clerkSecretKey ? clerkIdentityLookup(env.clerkSecretKey) : undefined);
  const translator =
    deps.translator === null ? undefined : (deps.translator ?? (env.anthropicApiKey ? createTranslator(env.anthropicApiKey, { timeoutMs: 10_000, maxRetries: 0 }) : undefined));
  const picks = createPickService(storage, undefined, translator);
  const helpers = createAuthHelpers({ auth, storage, identity });

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: buildCspDirectives({ clerkFrontendApi: clerkFrontendApiFromKey(env.clerkPublishableKey), dev }),
      },
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    }),
  );

  // Webhooks first: they verify signatures over the RAW body, so no JSON parser may run before them.
  app.use("/api/webhooks/clerk", clerkWebhookRouter({ storage, signingSecret: env.clerkWebhookSecret }));

  app.use(express.json({ limit: "64kb" }));
  if (auth.middleware) app.use("/api", auth.middleware);
  app.use(
    "/api",
    buildRoutes({
      storage,
      picks,
      helpers,
      linkPreview: deps.linkPreview ?? ((url) => fetchLinkPreview(url)),
      reader:
        deps.reader === null
          ? undefined
          : (deps.reader ?? (env.anthropicApiKey ? createMessageReader(env.anthropicApiKey) : undefined)),
      findCover: deps.coverFinder === null ? undefined : (deps.coverFinder ?? createCoverFinder()),
      rateLimits: deps.rateLimits,
    }),
  );
  app.use(buildSeoRoutes({ storage, appUrl: env.appUrl }));
  app.use(errorHandler);
  return app;
}
