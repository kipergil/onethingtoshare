import { ExternalLink, Film, MapPin, Search, ShoppingCart } from "lucide-react";
import { track } from "@/lib/analytics";
import { quickLinkFor, type QuickLink } from "@shared/quick-links";
import { imageSrc } from "@shared/images";
import type { Pick } from "@shared/types";
import { Button } from "@/components/ui/button";

/** The main picture's width: the whole column on a phone, half the page from md up. */
export const COVER_SIZES = "(min-width: 1120px) 540px, (min-width: 768px) 45vw, 100vw";

/**
 * Every picture a pick has: uploads first (each in several widths, so the browser picks one
 * for the screen), else the link's image.
 */
export function galleryOf(pick: Pick): Array<{ key: string; full: string; thumb: string; srcSet?: string }> {
  const uploads = (pick.images ?? []).map((id) => ({
    key: id,
    full: imageSrc(id, 960),
    thumb: imageSrc(id, 160),
    srcSet: [480, 960, 1600].map((w) => `${imageSrc(id, w)} ${w}w`).join(", "),
  }));
  if (uploads.length) return uploads;
  return pick.image_url ? [{ key: "link", full: pick.image_url, thumb: pick.image_url }] : [];
}

export const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

const QUICK_ICONS: Record<QuickLink["id"], typeof Film> = { imdb: Film, maps: MapPin, amazon: ShoppingCart, google: Search };

/** "Find it": the item's own link, then a quick search for its kind (IMDb, Google Maps, Amazon or Google). */
export function FindIt({ pick }: { pick: Pick }) {
  const quick = quickLinkFor(pick);
  if (!pick.link_url && !quick) return null;
  const Icon = quick ? QUICK_ICONS[quick.id] : null;
  return (
    <section aria-labelledby="find-it" className="mt-6 rounded-xl border border-border bg-paper p-4">
      <h2 id="find-it" className="label-caps text-muted-foreground">
        Find it
      </h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {pick.link_url ? (
          <Button asChild className="max-w-full rounded-full">
            <a href={pick.link_url} target="_blank" rel="noopener noreferrer nofollow ugc" onClick={() => track("outbound_click", { link: "original", host: hostOf(pick.link_url!), kind: pick.kind, item_id: pick.id })}>
              <ExternalLink aria-hidden /> Open Original
              <span className="min-w-0 max-w-[12rem] truncate font-normal opacity-75">· {hostOf(pick.link_url)}</span>
            </a>
          </Button>
        ) : null}
        {quick && Icon ? (
          <Button asChild variant="outline" className="rounded-full">
            <a href={quick.href} target="_blank" rel="noopener noreferrer nofollow" onClick={() => track("outbound_click", { link: quick.id, kind: pick.kind, item_id: pick.id })}>
              <Icon aria-hidden /> {quick.label}
            </a>
          </Button>
        ) : null}
      </div>
    </section>
  );
}

