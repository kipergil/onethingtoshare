# Oburpedia

_Code name and Directus names: One Thing to Share (`otts_` collections, "One Thing to Share …" policies). The site is branded Oburpedia._

A place where people share the things they would recommend: a film, a book, a place, a service, an activity, a supermarket product… The home page is a feed of everyone's things, filterable by kind. Each member has a profile laid out like a poster ("Favourites — A film and a book"). Members manage their own things.

Sharing starts with a **link**: paste one and the server reads the page's metadata (title, description, image, author/brand, and the likely kind) to fill in the form. Members can also upload **up to 3 photos** per item; the first is the cover.

**Forward a message to share it.** A WhatsApp message, an Instagram post or any link can be sent straight in:
- **Android:** install the site from Chrome ("Add to Home screen"). It then appears in the phone's share menu (a PWA share target, `manifest.webmanifest`).
- **iPhone:** a two-step Apple Shortcut that opens `/share?text=…`.
- **Computers:** a bookmarklet.
- **Anywhere:** a "Paste a message instead" box on the share page.

Each lands on `/share`. The server reads the link's page, and **Claude** (server-side, Anthropic SDK) reads the message to name the kind, title, maker and the sender's reason. The member checks the filled-in form before anything is posted. `/share-help` shows members how to set it up.

The app is **free for everyone, with no limits**. There are no plans, tiers or payments for now.

---

## Architecture

```
browser ──► Express (/api/*) ──► storage.ts ──► Directus (service token)
```

**The browser never talks to Directus.** Every read and write goes through an Express route, then the storage layer, then Directus using a server-only service token. Authorization (ownership, drafts, image ownership) is decided in Express, in front of Directus.

| Concern | Choice |
|---|---|
| Data + admin UI | Directus 11, reached only via `@directus/sdk` from `server/storage.ts` |
| Accounts | Clerk (`@clerk/express`, `@clerk/react` (Core 3)) |
| App | Vite + React 18 + TypeScript, wouter, TanStack Query, shadcn/ui on Tailwind, lucide-react, framer-motion (disclosure only) |
| API | One Express 5 app (ESM), also serves the SPA in local dev |
| Tests | Vitest projects `server` (node) and `client` (jsdom) + Testing Library |
| Deploy | Vercel: static SPA on the CDN, `/api/*` through one serverless function |

```
shared/      enums, Zod schemas, types, pure text and image rules (no I/O)
server/
  app.ts       builds the Express app (no listen)
  index.ts     local dev/prod server (Vite middleware in dev, dist/public in prod)
  routes.ts    HTTP layer: auth → validate (shared Zod) → service → status codes
  auth.ts      the two helpers: isAuthenticated, getCurrentUser
  storage.ts   THE ONLY module that calls Directus
  services/    permissions, payload shaping, member sync, picks (incl. image rules)
  lib/         directus client, schema guard, security (CSP + SSRF), link preview, clerk, env
  webhooks/    clerk.ts (svix), mounted before the JSON parser
  test/        fake Directus (real HTTP, real wire format) + helpers
client/src/
  pages/       one file per route
  components/  app components; components/ui/ is shadcn, unedited
  lib/         api fetcher, query hooks, query client, format
directus/      SEPARATE npm package: CLI that applies schema, permissions, flows; seeds
api/index.ts   Vercel serverless entrypoint (builds the app once per cold start)
```

### Data model (Directus folder `onethingtoshare`)

Nothing outside this folder is created or changed. That includes `directus_users`: app identities live in `otts_members`, so Directus panel accounts and app users stay separate.

**`otts_members`**: `id`, `external_user_id` (unique, Clerk id), `username` (unique), `display_name`, `avatar_url`, `bio`, `email` (private: only the member sees it, in Settings; prefilled once from Clerk at sign-up), `is_admin`, `role` (`member`/`editor`/`admin`; set by admins on the Review page; `is_admin` also counts as admin), `feed_filters` (csv: the kinds the home feed shows, e.g. `movie`, optionally narrowed to tags, e.g. `book:fiction`; empty shows everything), `date_created`, `date_updated`

**`otts_picks`**: `id`, `member` (m2o → otts_members, cascade), `kind` (`movie`, `series`, `book`, `music`, `podcast`, `place`, `service`, `supermarket_product`, `clothing`, `recipe`, `electronics`), `title`, `creator` (labelled per kind: Director, Author, Artist, Brand…), `note`, `link_url`, `image_url` (picture from the linked page), `images` (JSON list of up to 3 uploaded file ids; the first is the cover), `categories` (csv list of up to 5 category values for the kind, shown as tags), `my_one` (csv of the slots this thing is its member's "one" for: `*` for the kind overall, or a category value), `former_my_one` (csv of slots it held before being replaced), `completeness` (0–2: one point each for a picture and a link, set by the app; feeds, search and profiles show the most complete first, then newest), `status` (`published`/`draft`), `date_created`, `date_updated`

**`otts_likes`**: `id`, `pick` (m2o → otts_picks, cascade), `member` (m2o → otts_members, cascade), `key` (`<pick id>:<member id>`, unique, so a member likes a thing at most once), `date_created`

**`otts_dislikes`**: same fields as `otts_likes`. A member's like and dislike of a thing exclude each other: liking removes their dislike, disliking removes their like (and so the favorite). The item page shows both totals and the share that liked it.

**Similar things**: `GET /api/picks/:id/similar` returns up to 5 published things of the same kind, ranked by shared tags, then the same maker (author, brand…), then most complete and newest; shown as **More like this** at the bottom of the item page.

**`otts_change_requests`**: `id`, `type` (`edit`/`removal`), `pick` (m2o → otts_picks, set null: the request outlives a removed thing), `pick_title` (the thing's title when asked), `member` (who suggested it), `owner` (the thing's owner when suggested), `changes` (JSON: only the fields that would change, with their new values), `before` (JSON: those fields' values when suggested), `message` (optional reason), `status` (`pending`/`approved`/`rejected`), `reviewer` (m2o → otts_members, set null), `review_note`, `date_reviewed`, `date_created`

**Roles and suggested changes**:
- **Members** edit and delete their own things. On anyone else's published thing they get **Suggest a change** (`/picks/:id/suggest`): the same form, minus photos and visibility, plus an optional reason. Only the fields that differ are stored.
- **Editors** edit anyone's things directly and review every suggestion. They can't delete other people's things.
- **Admins** do everything editors do, delete anyone's things, and assign roles on the Review page (`PATCH /api/admin/members/:id`). An `is_admin` member is always an admin and can't be demoted from the app; nobody can demote themselves.
- **Review** (`/review`): editors and admins see every suggestion; a member sees the ones on their own things, which they may also approve or reject, and under **Your suggestions** the ones they made. Nobody reviews their own suggestion. Approving applies the change through the same rules as a direct edit; a suggestion can be decided once.
- **Removal requests**: anyone signed in who can't delete a published thing themselves (members, and editors on others' things) can **Request removal** with a short reason (`POST /api/picks/:id/removal`; one open request per member per thing). It goes through the same review. Approving deletes the thing and its photos; its other open requests are closed as rejected, and the request itself stays, with the thing's title. Deleting a thing directly also closes its open requests.
- **Email**: the Directus flow **"[One Thing to Share] Notify admins of a suggested change"** fires when a suggestion is created and emails every admin who has an email address, for suggested changes and removal requests alike (set in Settings), using the Directus instance's own mail settings (`EMAIL_*`). Editors and owners aren't emailed; they see waiting suggestions in the app.

**My one**: a member marks a published thing as their one for its kind overall and/or for any of its categories (`PUT /api/picks/:id/my-one`). Each slot is held by at most one of a member's things of that kind: taking a slot moves it from the previous holder into that thing's `former_my_one` (shown as "Previously …'s one"). Editing a thing keeps only the slots that still match its categories; changing its kind clears both lists, and turning it back into a draft clears `my_one`. Profiles show a member's ones first, and `?top=1` on the feed (or **Top things only** on the search page) shows only things that are someone's one. The feed itself offers **With a picture** (`?img=1`) and **With a link** (`?link=1`).

**Feed settings** (`/feed-settings`, linked from Settings and the feed's Customize chip) is where a member chooses which kinds, and which tags of a kind, their home feed shows.

**Discover mode** (`/discover`, from **Discover** in the top bar) shows other members' published things one at a time, newest first, optionally for one type (`GET /api/discover?kind=`). Drag or flick right (→, or the heart) to like, left (←, or ✕) to skip, and Undo takes back the last one. Things the member already likes and their own things are left out by the server; skips are kept per member in the browser's `localStorage` (up to 1000), so they don't follow the member to another device, and the empty state offers to show skipped ones again.

**Feed paging**: `GET /api/feed?page=N` returns 24 things per page, newest first, with `hasMore`; the server asks Directus for 25 to know whether another page exists. Filters (kind, category, the member's feed choice, top things) apply before paging. The client loads further pages with a **Show more** button. Profiles and favorites aren't paged (up to 200 each).

The **My favorites** page (`/favorites`, from `GET /api/me/favorites`) lists the things a member likes, most recently liked first; a liked thing its owner has turned back into a draft is left out.

**`otts_comments`**: `id`, `pick` (m2o → otts_picks, cascade), `member` (m2o → otts_members, cascade), `body` (up to 1000 characters), `date_created`

**Uploads** live in the Directus *file* folder `onethingtoshare`. Each file's description records the member who uploaded it (`otts-member:<id>`), so a member can attach only their own uploads. Removing a photo from a thing, or deleting the thing, deletes the file.

Columns from earlier versions (`otts_members.tier`, `stripe_customer_id`; `otts_picks.season`, `place`) are no longer declared or used. They stay in the database because `schema:apply` never drops anything.

Every enum is declared once, in `shared/enums.ts`. Directus select options, server validation and client UI are all generated from it. The per-kind "By" labels are there too (`PICK_KIND_CREATOR`).

---

## Environment variables

Every name is listed in `.env.example`. Only `VITE_*` values reach the browser.

| Name | Where | Purpose |
|---|---|---|
| `APP_URL` | server | Public origin (e.g. `https://www.oburpedia.xyz`) |
| `PORT` | local | Local server port (default 5000) |
| `DIRECTUS_URL` | server, CLI | Directus base URL |
| `DIRECTUS_SERVICE_TOKEN` | server | Static token of the app's service user. **Server-only, never `VITE_`.** |
| `DIRECTUS_ADMIN_TOKEN` | CLI / GitHub Action only | Used by `directus/` to apply schema/permissions/flows. Never set on Vercel. |
| `DIRECTUS_SERVICE_USER_EMAIL` | CLI (optional) | If set, `permissions:apply` ensures a service user with this email, the app role, and `DIRECTUS_SERVICE_TOKEN` as its token |
| `VITE_CLERK_PUBLISHABLE_KEY` | browser (build time) | Clerk publishable key |
| `VITE_GTM_ID` | browser (build time) | Optional. Google Tag Manager container (`GTM-…`); see Analytics |
| `VITE_GA_MEASUREMENT_ID` | browser (build time) | Optional. GA4 Measurement ID (`G-…`) used directly, when there is no container |
| `CLERK_PUBLISHABLE_KEY` | server | Same key; the server also derives the Clerk host for the CSP from it |
| `CLERK_SECRET_KEY` | server | Clerk backend key (session verification, JIT profile lookup) |
| `CLERK_WEBHOOK_SIGNING_SECRET` | server | Svix signing secret of the Clerk webhook endpoint |
| `ANTHROPIC_API_KEY` | server, optional | Lets Claude read forwarded messages. Without it, shares are still drafted from the link's page and the raw text |
| `DRIVE_BRIDGE_URL`, `DRIVE_BRIDGE_TOKEN` | weekly WhatsApp import (GitHub Action) only | The Drive bridge web app and its secret — see `docs/whatsapp-import/README.md`. Never set on Vercel. |

---

## First run

```bash
npm install                        # also covers the directus/ CLI locally
cp .env.example .env               # fill in the values
npm run directus:schema:apply      # 1. collections, fields, the uploads file folder (idempotent; a second run is a no-op)
npm run directus:permissions:apply # 2. "One Thing to Share Service" policy + role (+ service user if configured); needs step 1's file folder
npm run directus:flows:apply       # 3. flows (the admin email for suggested changes)
npm run dev                        # 4. http://localhost:5000
```

Every apply script accepts `-- --dry-run` to print the plan without changing anything.

Then, in the dashboards:
- **Clerk** → Webhooks → endpoint `https://<host>/api/webhooks/clerk`, events `user.created`, `user.updated`, `user.deleted`.
- **Directus**: to make the first app admin, set `role` to `admin` (or tick `is_admin`) on their `otts_members` row and give them an `email`. After that, admins assign roles on `/review`.

### Sample data (optional)

`npm run directus:seed:sample-data` adds one member, `@sample-dummy` ("Sample Member (dummy)"), and one thing for every kind. Every thing's title starts with `[Dummy]` and its note starts with "DUMMY RECORD". Running it again changes nothing. Add `-- --dry-run` to preview. To remove the member and all its things, run `npm run directus:seed:sample-data -- --remove`. The script uses `DIRECTUS_ADMIN_TOKEN`. The service token also works, because the script only touches `otts_*`.

Member sync: the Clerk webhook is the **primary** path. If someone's first request arrives before the webhook does, `getCurrentUser` upserts them just in time. Both paths call the same `upsertFromIdentity`.

---

## Deploy (Vercel)

`vercel.json` builds the SPA into `dist/public`, serves it from the CDN, and rewrites only `/api/*` to the serverless function `api/index.ts`. All other paths fall through to `index.html`. Set the server variables above in the Vercel project. Do **not** set `DIRECTUS_ADMIN_TOKEN` there.

**Deploy order:**

1. **Merge** to `main` (CI runs `npm run ci`).
2. **Deploy:** Vercel builds and promotes.
3. **Apply the schema:** GitHub → Actions → *Directus schema apply* → Run workflow (choose `schema`, or `schema+permissions` when policies changed). It uses the repository secrets `DIRECTUS_URL`, `DIRECTUS_ADMIN_TOKEN`, `DIRECTUS_SERVICE_TOKEN` and `DIRECTUS_SERVICE_USER_EMAIL`, and finishes by checking that a second run is a no-op.
4. **Confirm** `GET https://<host>/api/app-status` returns `"status": "healthy"`.

**Domain and sign-in:** the site lives at `https://www.oburpedia.xyz` (`oburpedia.xyz` and `onethingtoshare.vercel.app` redirect there). Production uses Clerk's production instance on `oburpedia.xyz`, whose DNS records (`clerk.`, `accounts.`, `clkmail.`, two DKIM records and `_dmarc`) are in Vercel DNS. Its `pk_live_`/`sk_live_` keys are set for the Production target only; Preview and local runs keep the development keys, because live keys only work on the production domain. Clerk production users get new IDs, so a member whose account existed on the development instance is relinked by updating `otts_members.external_user_id`.

Because the migration is a separate step, a deploy can get ahead of it. The app tolerates that (see below) and reports `"degraded"` with the pending fields until step 3 is done.

---

## Directus behaviours the code handles

1. **A read fails wholesale on one unknown field.** `server/lib/schema-guard.ts` keeps `OPTIONAL_FIELDS`, the fields added since the last applied migration. Every storage call goes through the guard. When a call fails, the guard probes which optional fields exist, prunes the missing ones from the field list (and the payload) in place, and retries once.
2. **Never retry a create.** Directus can insert the row and only then reject the response projection. Verified against Directus 11.17.4: it answers 204 with the row already inserted. So creates settle the schema question first, using the cached probe, and are sent exactly once.
3. **The probe cache expires after 5 minutes**, so a long-running process picks up a migration once it lands.
4. **A filter passes when its field is missing from the payload.** The create permissions assert `_submitted` as well as the value. Update permissions only constrain values, so partial updates stay legal.
5. **An omitted field is not the same as null.** Update payloads include only the keys the caller sent, on the server (`services/payload.ts`) and in the edit form (`buildPayload`).

**Adding a field:** declare it in `directus/src/schema/definitions.ts` and add it to `OPTIONAL_FIELDS`. Ship. Once it is applied in every environment, remove it from `OPTIONAL_FIELDS`.

**Categories** are defined once per kind in `shared/categories.ts` (film genres for movies and series, music genres, book genres, podcast topics, place types, service types and supermarket product categories). The form, the server's validation, the share reader and the Directus field's presets all use that file. They are stored as a Directus `csv` field because a `json` field can't be filtered; the feed filters with `_contains`, which is exact because no value contains another within a kind (a test enforces it). Changing an item's kind keeps only the tags that also belong to the new kind.

The kinds `activity` and `other` were retired. Things with a retired kind are left out of feeds and profiles; the sample-data seed deletes its own dummy things of those kinds.

**Adding a collection:** declare it, and add it to `OPTIONAL_COLLECTIONS`. Its callers ask `hasCollection` first (cached for the same 5 minutes) and degrade: likes and comments read as unavailable and their writes answer 503, while the rest of the app serves normally. The health route lists the missing collection by name.

The service policy is named **"One Thing to Share Service"**, never a bare "Service", so it cannot collide with another project's policy on a shared Directus. It has CRUD on `otts_members` and `otts_picks`, read/create/delete on `otts_likes`, `otts_dislikes` and `otts_comments` (no updates), read/create/update/delete on `otts_change_requests`, and can read, create and delete files **only inside the `onethingtoshare` file folder** (plus read that one folder's id). It has no admin access, no panel login, and no schema, role, policy or user access.

---

## Security

- `helmet` with an explicit CSP: script and connect sources are `'self'`, the Clerk Frontend API host (decoded from the publishable key) and Cloudflare Turnstile. It is checked by a test on a server-routed response. CDN-served static HTML carries no CSP header.
- **SSRF guard** for link previews: http(s) and default ports only, no credentials, every resolved address must be public, and the check runs again at connect time (DNS rebinding) and on every redirect. Size and time caps apply.
- **Uploads:** `POST /api/uploads` takes the raw image (max 4 MB; the browser shrinks photos to 1600 px first, which also strips EXIF/GPS). The type is decided by the file's **bytes** (JPEG, PNG, WebP, GIF), never by its name or declared type, so SVG and disguised files are refused. Images are served back through `GET /api/images/:id` (Directus resizes to one of a fixed set of widths and converts to WebP), with year-long immutable caching. The browser never sees Directus.
- **Rate limits:** `/api/me` (sign-in JIT path) 60/min, `/api/link-preview` 15/min, `/api/share/draft` 30 per 10 min, thing writes 30/min, uploads 30 per 10 min. These are abuse protection, not plan limits. The store is in-memory, so the limit applies per serverless instance.
- **Forwarded messages:** `POST /api/share/draft` needs a signed-in member, is limited to 30 per 10 minutes, and saves nothing.
  - The message text is untrusted: the prompt says so, and the reply is schema-constrained, then validated again on the server. An unknown kind or an empty title is thrown away.
  - Images in the draft come only from a page (SSRF-guarded), the member's own photo, or a catalogue cover, never from the model. A page picture that looks like a logo or a generic share card is skipped.
  - When nothing was linked, Claude may run up to two web searches (UK results) to pin down the item and find its page (IMDb for films and series, the brand's or a UK retailer's page for products, the place's own site…). That link is kept only when it is exactly one of the pages the search returned and isn't a search page or a social post; the page is then read for a cover. A shared link always wins.
  - Claude also writes a short note: the sender's own words when they give an opinion, otherwise a plain description of what the thing is.
  - If the page or the model fails, the member still gets a draft built from what's left.
- **Catalogue covers** (`server/lib/covers.ts`): when a draft or the form has a kind and title but no picture, the server looks one up in free, keyless catalogues: Wikipedia (films, series, books, music, podcasts, places), Open Library (books), Apple's search API (films, series, music, podcasts) and Open Food Facts (supermarket products). Services are never looked up.
  - The hosts are fixed and every query value is URL-encoded, so no member-supplied address is fetched; each call times out after 4 s.
  - A result is used only when its title matches exactly (accents, brackets and subtitles aside) and its maker or brand agrees when both are known; Wikipedia logos, flags and maps are refused. A wrong cover is worse than none, so anything less is dropped (`shared/covers.ts`).
  - `POST /api/covers/find` (signed-in, 15/min) backs the form's **Find a cover** button and its automatic lookup.
- **Webhooks** verify signatures over the raw body (svix for Clerk).

## Tests

`npm run ci` runs the typecheck (server, client), the full Vitest suite, the build, and `scripts/verify-build.mjs`. The verifier checks three things:
- opacity-modifier classes (`bg-accent/10`, …) compiled with an alpha channel;
- every colour token holds bare HSL channels;
- no server secret name or value (including the live `DIRECTUS_SERVICE_TOKEN` when it is set) appears in the built client.

The suite tests rules rather than plumbing: permission resolution, image rules (content sniffing, 3 per item, only your own uploads, clean-up), the schema guard, payload shaping, link-preview parsing and kind guessing, SSRF, persona access, and webhooks. `server/old-schema.test.ts` stands up a fake Directus over real HTTP holding the **old** schema and checks that the app still serves, creates exactly one row, and reports `degraded`. Each risky rule was also deleted on its own to confirm that a test fails without it.

## Bulk imports

`npm run directus:import:picks -- --file <import.json> [--dry-run]` creates one member (found by an `import:` id, so no sign-in can claim it) and its things from a JSON file. Every item is checked with the API's own `pickCreateSchema` before anything is written, things are matched by (member, kind, title) so a second run creates nothing, and a create is never retried. See `directus/src/seeds/import-picks.ts` for the file shape.

`npm run directus:backfill:pick-completeness [-- --dry-run]` sets `completeness` on every thing from its picture and link. Run it once after `schema:apply` first adds the field; it only writes things whose score differs, so re-running it changes nothing.

### Data fixers (on demand)

`npm run directus:fix:store-covers [-- --dry-run] [--report report.csv]` gives supermarket products that have no picture their supermarket's logo (Tesco, Sainsbury's, Asda, Morrisons, Waitrose, M&S, Lidl, Aldi, Co-op, Iceland, Ocado, Costco, Whole Foods), and fills an empty brand for a store's own label. A store is used only when it's certain: the brand field names it, the link is on its site, the title names exactly one store, or the note names one store as where it's from (not as a comparison). Rules and tests: `shared/stores.ts`. It only fills gaps, so re-running it changes nothing. Logos are served by the app from `client/public/store-logos/`, and a logo doesn't count as a picture for feed order or the "With a picture" filter. Run it from GitHub too: Actions → **Data fixers** (dry run by default); the weekly WhatsApp import also runs it after posting.

**Turkish and English search.** Every pick has its title and note in both languages (`title_tr`, `note_tr`, `title_en`, `note_en`, made by Claude Haiku; names and brands stay as they are, and editors can correct them in Directus) and a hidden `search_text`: title, maker, note, both translations and its tags in English and Turkish (`shared/categories-tr.ts`), lowercased with plain letters (`shared/search-text.ts`). A search word is folded the same way, so "sucugu" finds "Sucuğu", "ceviz" finds "Roasted Pecans" and "fırın" finds anything tagged Bakery. The app translates a pick when it's shared and again when its title or note changes (best effort, with ANTHROPIC_API_KEY; a failed translation is cleared, never left stale), and rewrites the search text whenever any of it changes. `npm run directus:fix:translations [-- --dry-run] [--limit 50] [--report report.csv] [--search-only]` translates picks without both titles and brings every search text up to date; it saves as it goes and is safe to re-run. Actions → **Data fixers** runs it too, and the weekly WhatsApp import runs it after posting.

`docs/imports/uk-oburlar/review.html` is the review list for the WhatsApp group import posted under **@uk-oburlar**: recommendations extracted by Claude, with no member names or phone numbers.

### Weekly WhatsApp import

`.github/workflows/whatsapp-import.yml` runs every Monday (and on demand). If an export is waiting in the Drive folder `uk-oburlar-exports`, it posts the new recommendations under **@uk-oburlar** and deletes the file; with no file it stops. The code is in `importer/` (`npm run importer:whatsapp`), the run log is the `otts_import_runs` collection, and setup — the Drive bridge script and the five secrets — is in [`docs/whatsapp-import/README.md`](docs/whatsapp-import/README.md).

## Analytics

Loaded only when `VITE_GTM_ID` (or `VITE_GA_MEASUREMENT_ID`) is set; the code is `client/src/lib/analytics.ts`.
A cookie notice asks once; until a visitor allows it, Consent Mode keeps `analytics_storage` denied (no
cookies, anonymous pings only). "Cookie settings" in the footer reopens it. No names, emails or member ids
are sent; profile paths are reported as `/u/:username`.

With Tag Manager every event is a data layer push, e.g. `{ event: "search", search_term: "simit", results: 12 }`.
Events: `page_view`, `search`, `filter`, `sort`, `view_pick`, `like`/`unlike`, `dislike`/`undislike`,
`comment`, `share`, `outbound_click`, `step`, `discover_swipe`, `discover_kind`, `view_collection`,
`preview_wall`, `preview_wall_click`, `promo_click`, `load_more`, `create_pick`, `change_request`, `login`; the data layer
variable `signed_in` says whether the visitor is signed in. In the container:

1. **Google tag** with the GA4 Measurement ID (`G-7LL3LYPPGT`), trigger *Initialization – All Pages*. It
   counts page views itself (GA4 enhanced measurement follows the app's route changes), so the app's own
   `page_view` push is left out of the event tag below; it is there for containers that want to use it instead.
2. **GA4 Event tag**: Event Name `{{Event}}`, trigger a *Custom Event* with regex
   `^(search|filter|sort|view_pick|un?like|un?dislike|comment|share|outbound_click|step|discover_swipe|discover_kind|view_collection|preview_wall|preview_wall_click|promo_click|load_more|create_pick|change_request|login)$`,
   and event parameters from *Data Layer Variables* of the same names (`search_term`, `results`,
   `no_results`, `where`, `filters`, `flags`, `sort`, `item_id`, `item_name`, `kind`, `tag`, `link`, `host`,
   `direction`, `input`, `collection`, `action`, `type`, `method`, `hidden`, `noun`, `signed_in`).
3. In GA4, register those parameters as custom dimensions (`results` as a metric).

Steps 2's variables, trigger and tag are in `docs/analytics/gtm-oburpedia-events.json`: in Tag Manager,
Admin → Import Container → that file → the existing workspace → **Merge** (rename conflicts), then Submit → Publish. Step 3
is `docs/analytics/ga4-setup.gs`: a Google Apps Script (instructions at its top) that registers the custom
dimensions and metrics and sets data retention to 14 months; it only adds what's missing.

## Collections (Seçkiler)

`/collections` lists ready-made feed searches ("Turkish Breakfast Table", "Lidl Gems"…). Each is a row in the Directus collection `otts_collections`: words (`q`), types and tags (`types`, e.g. `place:bakery,place:market`), `with_image` / `with_link`, `sort`, plus titles and descriptions in English and Turkish, an emoji, `position` and `featured`. Only `published` rows with at least one pick are listed.

- **Everyone** sees a collection's summary: its count, types and a mosaic of four covers. **Only signed-in members** get its picks (`GET /api/collections/:slug/picks` answers 401 otherwise).
- **Editing:** in Directus, under the onethingtoshare folder. Give an editor a Directus user with the role *One Thing to Share Collections Editor*: it can add, edit and delete collections and nothing else. Changes show on the site within about 5 minutes (server cache).
- **Seed:** `npm run directus:seed:collections` adds the first 25 when missing (admin token). It never changes an existing row; a deleted one comes back, so unpublish instead of deleting.

