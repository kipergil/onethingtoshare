# Weekly WhatsApp import

Every Monday at 06:17 UTC a GitHub Action looks in the Google Drive folder **uk-oburlar-exports**.

- **No file there:** the job stops. Nothing runs and nothing is spent.
- **An export there:** it reads only the messages newer than the last run, finds the recommendations with Claude, fills in links and covers, posts them under **@uk-oburlar**, and then **deletes the file**.

You can also start it by hand: GitHub → Actions → *WhatsApp import (weekly)* → Run workflow. Tick *dry run* to see the counts without posting or deleting anything.

## Each week (about 10 seconds)

1. WhatsApp → the group → ⋮ (or the group name on iPhone) → **More → Export chat → Without media**.
2. Save it to Google Drive, into the folder **uk-oburlar-exports**.

Each export repeats the whole history; the importer remembers where it stopped, so nothing is read or posted twice.

## What is kept, and what isn't

- Member names are swapped for codes like "M1" before anything leaves the job, and those codes are never stored. Phone numbers, e-mail addresses and @mentions are removed. Only that cleaned text goes to Claude.
- Links people shared are kept. A link is used for an item only when it appears word for word in the messages about it.
- Directus gets the posted items, plus one row per run in `otts_import_runs`: the time of the newest message read, hashes of the messages at that exact time, and counts. No text, names or numbers.
- The job's log and summary show counts only.
- The export is deleted from Drive once it has been processed. If anything went wrong, the file stays, and the next run tries it again.

## What gets posted

- **Posted:** a clear recommendation, or anything mentioned more than once. This is the same rule as the first import. Passing mentions are skipped.
- **Skipped:** items the app already has (same type and name, or the same link), under any member.
- **Link:** the one shared in the chat; otherwise a page found by a short web search (kept only if it was one of the search results); otherwise a Google Maps search (places) or a Google search.
- **Cover:** the linked page's picture (unless it looks like a logo); otherwise the free catalogues the app already uses.

## One-time setup

### 1. Drive folder
Create a folder named exactly `uk-oburlar-exports` in your Google Drive.

### 2. The Drive bridge (Apps Script)
GitHub can't delete files in a personal Drive, so a tiny script that runs as you does the listing, downloading and deleting, for that one folder only.

1. Go to <https://script.google.com> → **New project**, and paste in [`drive-bridge.gs`](./drive-bridge.gs).
2. **Project Settings → Script properties:** add `BRIDGE_TOKEN` with a long random value. Keep it; it's also a GitHub secret below.
3. **Services (+):** add **Drive API**, so deleted exports are removed for good rather than sent to the bin.
4. **Deploy → New deployment → Web app**. Set *Execute as* to **Me** and *Who has access* to **Anyone**, then authorise it. Copy the web app URL.

"Anyone" only means the URL can be called. Without the token, every request is refused.

### 3. GitHub secrets
Repository → Settings → Secrets and variables → Actions. Add these to the **production** environment, or as repository secrets:

| Secret | Value |
|---|---|
| `DIRECTUS_URL` | the Directus address |
| `DIRECTUS_SERVICE_TOKEN` | the app's service token, the same one Vercel uses |
| `ANTHROPIC_API_KEY` | an Anthropic API key with credit |
| `DRIVE_BRIDGE_URL` | the web app URL from step 2 |
| `DRIVE_BRIDGE_TOKEN` | the `BRIDGE_TOKEN` value from step 2 |

### 4. Starting point
The importer refuses to run without a saved starting point, so it never re-reads the whole history. It was seeded from the export imported by hand, at its newest message, 13 Dec 2026 20:06. To seed it again from another export:

```
DIRECTUS_URL=… DIRECTUS_SERVICE_TOKEN=… npm run importer:seed-cursor -- --file export.zip
```

## Cost
For each run with an export, Claude reads only the new messages. A week of a busy group is roughly $0.20–1, plus about $0.01 per item that needs a web search for its link.
