import { useEffect } from "react";

const SITE = "Oburpedia";
const MAX_DESCRIPTION = 160;

/**
 * Gives a page its own <title> and meta description while it is open, so search results and
 * shared tabs show what the page is about; the site defaults come back when it closes.
 */
export function usePageMeta(
  title: string | null | undefined,
  description?: string | null,
) {
  useEffect(() => {
    if (!title) return;
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="description"]',
    );
    const before = {
      title: document.title,
      description: meta?.content ?? null,
    };
    document.title = `${title} · ${SITE}`;
    const text = description?.replace(/\s+/g, " ").trim();
    if (meta && text)
      meta.content =
        text.length > MAX_DESCRIPTION
          ? `${text.slice(0, MAX_DESCRIPTION - 1).trimEnd()}…`
          : text;
    return () => {
      document.title = before.title;
      if (meta && before.description !== null)
        meta.content = before.description;
    };
  }, [title, description]);
}
