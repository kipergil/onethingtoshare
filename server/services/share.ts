/**
 * Builds a draft pick from a forwarded message: read the link's page (SSRF-guarded),
 * ask Claude to read the message, and merge. Every step is optional — a failing page
 * or model only means a thinner draft, never a failed share.
 */
import {
  buildShareDraft,
  cleanReading,
  messageWords,
  pickShareLink,
  type ShareDraft,
  type ShareDraftRequest,
} from "../../shared/share.js";
import type { LinkPreview } from "../../shared/types.js";
import type { MessageReader } from "../lib/anthropic.js";

export interface ShareDeps {
  linkPreview: (url: string) => Promise<LinkPreview>;
  reader?: MessageReader;
  log?: (msg: string, err: unknown) => void;
}

export async function draftFromShare(req: ShareDraftRequest, deps: ShareDeps): Promise<ShareDraft> {
  const log = deps.log ?? ((msg, err) => console.warn(msg, err instanceof Error ? err.message : err));
  const link = pickShareLink(req);
  const words = messageWords(req);

  let preview: LinkPreview | null = null;
  if (link) {
    try {
      preview = await deps.linkPreview(link);
    } catch (err) {
      log("[share] page read failed", err);
    }
  }

  let reading = null;
  if (deps.reader) {
    try {
      // Whatever the model said is validated here: an unknown kind or empty title is dropped.
      reading = cleanReading(await deps.reader({ words, link, preview }));
    } catch (err) {
      log("[share] message reading failed", err);
    }
  }

  return buildShareDraft({ link, preview, reading, words });
}
