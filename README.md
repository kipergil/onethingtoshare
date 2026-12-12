# One Thing to Share

A place where people share **the one thing** they would recommend in each kind (a film, a book, a place, a service, an activity…) every year. The home page is a feed of everyone's picks, filterable by kind. Each member has a profile laid out like a poster ("2026 favourites — A film and a book"). Members manage their own picks.

- **Free:** one pick per kind per season (that's the whole idea).
- **Plus:** up to five per kind, plus private drafts.

---

## Architecture

```
browser ──► Express (/api/*) ──► storage.ts ──► Directus (service token)
```

**The browser never talks to Directus.** Every read and write goes through an Express route, then the storage layer, then Directus using a server-only service token. Authorization (ownership, drafts, quotas, tier) is decided in Express, in front of Directus.

| Concern | Choice |
|---|---|
| Data + admin UI | Directus 11, reached only via `@directus/sdk` from `server/storage.ts` |
| Accounts | Clerk (`@clerk/express`, `@clerk/react` (Core 3)) |
| Payments | Stripe Checkout + Billing Portal, by redirect only (no Stripe.js) |
| App | Vite + React 18 + TypeScript, wouter, TanStack Query, shadcn/ui on Tailwind, lucide-react, framer-motion (disclosure only) |
| API | One Express 5 app (ESM), also serves the SPA in local dev |
| Tests | Vitest projects `server` (node) and `client` (jsdom) + Testing Library |
| Deploy | Vercel: static SPA on the CDN, `/api/*` through one serverless function |

```
shared/      enums, Zod schemas, types, pure text logic, limits.ts, pricing.ts (no I/O)
server/
  app.ts       builds the Express app (no listen)
  index.ts     local dev/prod server (Vite middleware in dev, dist/public in prod)
  routes.ts    HTTP layer: auth → validate (shared Zod) → service → status codes
  auth.ts      the two helpers: isAuthenticated, getCurrentUser
  storage.ts   THE ONLY module that calls Directus
  services/    quota, permissions, payload shaping, member sync, picks, billing
  lib/         directus client, schema guard, security (CSP + SSRF), link preview, clerk, stripe, env
  webhooks/    clerk.ts (svix), stripe.ts, mounted before the JSON parser
  test/        fake Directus (real HTTP, real wire format) + helpers
client/src/
  pages/       one file per route
  components/  app components; components/ui/ is shadcn, unedited
  lib/         api fetcher, query hooks, query client, format
directus/      SEPARATE npm package: CLI that applies schema, permissions, flows; backfills
api/index.ts   Vercel serverless entrypoint (builds the app once per cold start)
```

### Data model (Directus folder `onethingtoshare`)

Nothing outside this folder is created or changed. That includes `directus_users`: app identities live in `otts_members`, so Directus panel accounts and app users stay separate.

**`otts_members`**: `id`, `external_user_id` (unique, Clerk id), `username` (unique), `display_name`, `avatar_url`, `bio`, `tier` (`free`/`plus`, written only by the Stripe webhook), `stripe_customer_id`, `is_admin`, `date_created`, `date_updated`

**`otts_picks`**: `id`, `member` (m2o → otts_members, cascade), `kind` (`movie`, `series`, `book`, `music`, `podcast`, `place`, `service`, `activity`, `other`), `title`, `creator`, `note`, `season` (year), `link_url`, `image_url`, `place`, `status` (`published`/`draft`), `date_created`, `date_updated`

Every enum is declared once, in `shared/enums.ts`. Directus select options, server validation and client UI are all generated from it.

### Tiers

| | Free | Plus |
|---|---|---|
| Picks per kind per season | 1 | 5 |
| New picks per UTC day | 10 | 50 |
| Drafts | – | ✓ |

The enforcement numbers live in `shared/limits.ts` and the marketing copy in `shared/pricing.ts`. `shared/limits-pricing.test.ts` checks that every promise on the pricing page matches the gate. Enforcement happens in `server/services/quota.ts`. The UI reads the same limits only to decide what to show as locked.

---

## Environment variables

Every name is listed in `.env.example`. Only `VITE_*` values reach the browser.

| Name | Where | Purpose |
|---|---|---|
| `APP_URL` | server | Public origin, used for Stripe return URLs (e.g. `https://onethingtoshare.app`) |
| `PORT` | local | Local server port (default 5000) |
| `DIRECTUS_URL` | server, CLI | Directus base URL |
| `DIRECTUS_SERVICE_TOKEN` | server | Static token of the app's service user. **Server-only, never `VITE_`.** |
| `DIRECTUS_ADMIN_TOKEN` | CLI / GitHub Action only | Used by `directus/` to apply schema/permissions/flows. Never set on Vercel. |
| `DIRECTUS_SERVICE_USER_EMAIL` | CLI (optional) | If set, `permissions:apply` ensures a service user with this email, the app role, and `DIRECTUS_SERVICE_TOKEN` as its token |
| `VITE_CLERK_PUBLISHABLE_KEY` | browser (build time) | Clerk publishable key |
| `CLERK_PUBLISHABLE_KEY` | server | Same key; the server also derives the Clerk host for the CSP from it |
| `CLERK_SECRET_KEY` | server | Clerk backend key (session verification, JIT profile lookup) |
| `CLERK_WEBHOOK_SIGNING_SECRET` | server | Svix signing secret of the Clerk webhook endpoint |
| `STRIPE_SECRET_KEY` | server (optional) | Enables billing |
| `STRIPE_WEBHOOK_SECRET` | server (optional) | Signing secret of the Stripe webhook endpoint |
| `STRIPE_PRICE_PLUS` | server (optional) | Price id of the Plus subscription |

Billing stays switched off (the UI says "opening soon" and `/api/billing/*` returns 503) until `STRIPE_SECRET_KEY` and `STRIPE_PRICE_PLUS` are set.

---

## First run

```bash
npm install                        # also covers the directus/ CLI locally
cp .env.example .env               # fill in the values
npm run directus:schema:apply      # 1. collections + fields (idempotent; run it twice: second run is a no-op)
npm run directus:permissions:apply # 2. "One Thing to Share Service" policy + role (+ service user if configured)
npm run directus:flows:apply       # 3. flows (none declared today; a safe no-op)
npm run dev                        # 4. http://localhost:5000
```

Every apply script accepts `-- --dry-run` to print the plan without changing anything.

Then, in the dashboards:
- **Clerk** → Webhooks → endpoint `https://<host>/api/webhooks/clerk`, events `user.created`, `user.updated`, `user.deleted`.
- **Stripe** → a recurring price for Plus (put its id in `STRIPE_PRICE_PLUS`). Add a webhook to `https://<host>/api/webhooks/stripe` with events `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`. Enable the Billing Portal.
- **Directus**: to make someone an app admin, tick `is_admin` on their `otts_members` row.

### Sample data (optional)

`npm run directus:seed:sample-data` adds one member, `@sample-dummy` ("Sample Member (dummy)"), and one pick for every kind. Every pick's title starts with `[Dummy]` and its note starts with "DUMMY RECORD". Running it again changes nothing. Add `-- --dry-run` to preview. To remove the member and all its picks, run `npm run directus:seed:sample-data -- --remove`. The script uses `DIRECTUS_ADMIN_TOKEN`. The service token also works, because the script only touches `otts_*`.

Member sync: the Clerk webhook is the **primary** path. If someone's first request arrives before the webhook does, `getCurrentUser` upserts them just in time. Both paths call the same `upsertFromIdentity`.

---

## Deploy (Vercel)

`vercel.json` builds the SPA into `dist/public`, serves it from the CDN, and rewrites only `/api/*` to the serverless function `api/index.ts`. All other paths fall through to `index.html`. Set the server variables above in the Vercel project. Do **not** set `DIRECTUS_ADMIN_TOKEN` there.

**Deploy order:**

1. **Merge** to `main` (CI runs `npm run ci`).
2. **Deploy:** Vercel builds and promotes.
3. **Apply the schema:** GitHub → Actions → *Directus schema apply* → Run workflow (choose `schema`, or `schema+permissions` when policies changed). It uses the repository secrets `DIRECTUS_URL`, `DIRECTUS_ADMIN_TOKEN`, `DIRECTUS_SERVICE_TOKEN` and `DIRECTUS_SERVICE_USER_EMAIL`, and finishes by checking that a second run is a no-op.
4. **Confirm** `GET https://<host>/api/app-status` returns `"status": "healthy"`.

Because the migration is a separate step, a deploy can get ahead of it. The app tolerates that (see below) and reports `"degraded"` with the pending fields until step 3 is done.

---

## Directus behaviours the code handles

1. **A read fails wholesale on one unknown field.** `server/lib/schema-guard.ts` keeps `OPTIONAL_FIELDS`, the fields added since the last applied migration. Every storage call goes through the guard. When a call fails, the guard probes which optional fields exist, prunes the missing ones from the field list (and the payload) in place, and retries once.
2. **Never retry a create.** Directus can insert the row and only then reject the response projection. Verified against Directus 11.17.4: it answers 204 with the row already inserted. So creates settle the schema question first, using the cached probe, and are sent exactly once.
3. **The probe cache expires after 5 minutes**, so a long-running process picks up a migration once it lands.
4. **A filter passes when its field is missing from the payload.** The create permissions assert `_submitted` as well as the value. Update permissions only constrain values, so partial updates stay legal.
5. **An omitted field is not the same as null.** Update payloads include only the keys the caller sent, on the server (`services/payload.ts`) and in the edit form (`buildPayload`).

**Adding a field:** declare it in `directus/src/schema/definitions.ts` and add it to `OPTIONAL_FIELDS`. Ship. Once it is applied in every environment, remove it from `OPTIONAL_FIELDS`.

The service policy is named **"One Thing to Share Service"**, never a bare "Service", so it cannot collide with another project's policy on a shared Directus. It has CRUD on `otts_members` and `otts_picks` only: no admin access, no panel login, and no schema, role, policy or user access.

---

## Security

- `helmet` with an explicit CSP: script and connect sources are `'self'`, the Clerk Frontend API host (decoded from the publishable key) and Cloudflare Turnstile. It is checked by a test on a server-routed response. CDN-served static HTML carries no CSP header.
- **SSRF guard** for link previews: http(s) and default ports only, no credentials, every resolved address must be public, and the check runs again at connect time (DNS rebinding) and on every redirect. Size and time caps apply.
- **No uploads.** Cover images are https links that the browser loads directly. Nothing is stored server-side, so there is no SVG/XSS upload surface.
- **Rate limits:** `/api/me` (sign-in JIT path) 60/min, `/api/billing/*` 10/min, `/api/link-preview` 15/min. The store is in-memory, so the limit applies per serverless instance.
- **Webhooks** verify signatures over the raw body (svix for Clerk, Stripe's HMAC for Stripe). The Stripe webhook is the only writer of `tier`.

## Tests

`npm run ci` runs the typecheck (server, client), the full Vitest suite, the build, and `scripts/verify-build.mjs`. The verifier checks three things:
- opacity-modifier classes (`bg-accent/10`, …) compiled with an alpha channel;
- every colour token holds bare HSL channels;
- no server secret name or value (including the live `DIRECTUS_SERVICE_TOKEN` when it is set) appears in the built client.

The suite tests rules rather than plumbing: quotas, permission resolution, the schema guard, payload shaping, user-text parsing, SSRF, pricing vs limits, persona access, and webhooks. `server/old-schema.test.ts` stands up a fake Directus over real HTTP holding the **old** schema and checks that the app still serves, creates exactly one row, and reports `degraded`. Each risky rule was also deleted on its own to confirm that a test fails without it.
