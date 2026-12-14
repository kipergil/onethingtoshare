/**
 * Builds a draft pick from a forwarded message: read the link's page (SSRF-guarded),
 * ask Claude to read the message, and merge. Every step is optional — a failing page
 * or model only means a thinner draft, never a failed share.
 */
import {
  buildShareDraft,
  cleanReading,
  draftNeedsCover,
  messageWords,
  pickShareLink,
  type ShareDraft,
  type ShareDraftRequest,
} from "../../shared/share.js";
import type { LinkPreview } from "../../shared/types.js";
import type { MessageReader, ReaderImage } from "../lib/anthropic.js";
import type { CoverFinder } from "../lib/covers.js";
import { badRequest } from "./errors.js";

export interface ShareDeps {
  linkPreview: (url: string) => Promise<LinkPreview>;
  reader?: MessageReader;
  /** The member's own upload, ready for the model; null when it isn't theirs or doesn't exist. */
  loadImage?: (id: string) => Promise<ReaderImage | null>;
  /** Removes an upload that turned out not to be needed (a screenshot, not a cover). Best effort. */
  discardImage?: (id: string) => Promise<void>;
  /** Looks a cover up in public catalogues when the draft has no picture of its own. */
  findCover?: CoverFinder;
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

  // Only the member's own upload may be read; anything else is refused before any model call.
  let image: ReaderImage | null = null;
  if (req.image) {
    image = deps.loadImage ? await deps.loadImage(req.image) : null;
    if (!image) throw badRequest("That image isn't available — add it again");
  }

  let reading = null;
  if (deps.reader) {
    try {
      // Whatever the model said is validated here: an unknown kind or empty title is dropped.
      reading = cleanReading(await deps.reader({ words, link, preview, kindHint: req.kind ?? null, image }));
    } catch (err) {
      log("[share] message reading failed", err);
    }
  }

  // Nothing was linked, but the web search found the item's page: use it, and read it for a cover.
  const found = !link && reading?.link_url ? reading.link_url : null;
  if (found) {
    try {
      preview = await deps.linkPreview(found);
    } catch (err) {
      log("[share] found page read failed", err);
    }
  }

  const draft = buildShareDraft({ link: link ?? found, preview, reading, words, kindHint: req.kind ?? null, image: req.image ?? null });
  if (found) draft.sources.push("web");
  if (req.image && !draft.images.includes(req.image) && deps.discardImage) {
    await deps.discardImage(req.image).catch((err) => log("[share] discarding the image failed", err));
  }
  if (deps.findCover && draftNeedsCover(draft)) {
    try {
      const cover = await deps.findCover({ kind: draft.kind, title: draft.title, creator: draft.creator });
      if (cover) return { ...draft, image_url: cover.image_url, cover_source: cover.source, sources: [...draft.sources, "catalog"] };
    } catch (err) {
      log("[share] cover lookup failed", err);
    }
  }
  return draft;
}
