import { Lock } from "lucide-react";
import { Link } from "wouter";
import type { PickKind } from "@shared/enums";
import { imageSrc } from "@shared/images";
import type { CollectionCover, CollectionSearch, CollectionSummary } from "@shared/types";
import { parseFeedFilters } from "@shared/feed";
import { href as feedHref } from "@/lib/feed-search";
import { cn } from "@/lib/utils";
import { KindIcon } from "./kind-icon";
import { KIND_BG } from "./pick-cover";

export const collectionHref = (slug: string) => `/collections/${slug}`;

/** The feed address that shows the same picks as a collection. */
export function collectionFeedHref(s: CollectionSearch): string {
  return feedHref({ q: s.q ?? "", sel: parseFeedFilters((s.show ?? "").split(",").filter(Boolean)), img: !!s.img, link: !!s.link, sort: s.sort ?? "best" });
}

const coverSrc = (c: CollectionCover, width: number) => (c.images[0] ? imageSrc(c.images[0], width) : c.image_url);

/**
 * Four tiles: the collection's pictures, then its types' colours for the rest, so a
 * collection with fewer pictures still reads as a set.
 */
export function CollectionMosaic({ covers, kinds, className, width = 320 }: { covers: CollectionCover[]; kinds: PickKind[]; className?: string; width?: number }) {
  const fill: PickKind[] = kinds.length ? kinds : ["supermarket_product"];
  const tiles = Array.from({ length: 4 }, (_, i) => covers[i] ?? { kind: fill[i % fill.length], image_url: null, images: [] });
  return (
    <div className={cn("grid grid-cols-2 grid-rows-2 gap-0.5 overflow-hidden bg-border", className)} aria-hidden>
      {tiles.map((c, i) => {
        const src = coverSrc(c, width);
        return (
          <div key={i} className={cn("relative flex items-center justify-center overflow-hidden", KIND_BG[c.kind])}>
            {src ? (
              <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <KindIcon kind={c.kind} className="h-7 w-7 text-[hsl(var(--kind-ink)/0.75)]" strokeWidth={1.5} />
            )}
          </div>
        );
      })}
    </div>
  );
}

export const picksLabel = (n: number) => `${n.toLocaleString()} ${n === 1 ? "pick" : "picks"}`;

/** A collection in the index: its mosaic, names in both languages, what's inside. */
export function CollectionCard({ collection: c, locked, large }: { collection: CollectionSummary; locked: boolean; large?: boolean }) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
      <div className="relative">
        <CollectionMosaic covers={c.covers} kinds={c.kinds} className={large ? "aspect-[16/10]" : "aspect-[4/3]"} width={large ? 480 : 320} />
        {c.emoji ? (
          <span className="absolute bottom-3 left-3 flex h-10 w-10 items-center justify-center rounded-full bg-background/95 text-xl shadow-sm" aria-hidden>
            {c.emoji}
          </span>
        ) : null}
        {locked ? (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-background/95 px-2.5 py-1 text-xs font-medium shadow-sm">
            <Lock className="h-3 w-3" aria-hidden /> Members
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h3 className={cn("font-display font-semibold leading-tight", large ? "text-2xl" : "text-lg")}>
          <Link href={collectionHref(c.slug)} className="after:absolute after:inset-0 after:rounded-2xl after:content-[''] focus-visible:outline-none">
            {c.title}
          </Link>
        </h3>
        {c.title_tr && c.title_tr !== c.title ? (
          <p lang="tr" className="mt-0.5 text-sm italic text-muted-foreground">
            {c.title_tr}
          </p>
        ) : null}
        {c.description ? <p className={cn("mt-2 text-sm text-muted-foreground", large ? "line-clamp-3" : "line-clamp-2")}>{c.description}</p> : null}
        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          <span className="type-count tabular-nums">{picksLabel(c.count)}</span>
          <span className="flex items-center gap-1.5 text-muted-foreground" aria-label={`Types: ${c.kinds.join(", ")}`}>
            {c.kinds.slice(0, 4).map((k) => (
              <KindIcon key={k} kind={k} className="h-4 w-4" />
            ))}
          </span>
        </div>
      </div>
    </article>
  );
}

export function CollectionCardSkeleton({ large }: { large?: boolean }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className={cn("animate-pulse bg-muted", large ? "aspect-[16/10]" : "aspect-[4/3]")} />
      <div className="space-y-2 p-4 sm:p-5">
        <div className="h-5 w-2/3 animate-pulse rounded bg-muted" />
        <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
        <div className="h-4 w-full animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}
