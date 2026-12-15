import { Lock } from "lucide-react";
import { Link } from "wouter";
import type { PickKind } from "@shared/enums";
import type { CollectionSearch, CollectionSummary } from "@shared/types";
import { parseFeedFilters } from "@shared/feed";
import { href as feedHref } from "@/lib/feed-search";
import { cn } from "@/lib/utils";
import { KindIcon } from "./kind-icon";

export const collectionHref = (slug: string) => `/collections/${slug}`;

/** The feed address that shows the same picks as a collection. */
export function collectionFeedHref(s: CollectionSearch): string {
  return feedHref({ q: s.q ?? "", sel: parseFeedFilters((s.show ?? "").split(",").filter(Boolean)), img: !!s.img, link: !!s.link, sort: s.sort ?? "best" });
}

/** Static class names per kind so Tailwind can see them: a soft wash of the kind's colour. */
const KIND_TINT: Record<PickKind, string> = {
  movie: "bg-kind-movie/15",
  series: "bg-kind-series/15",
  book: "bg-kind-book/15",
  music: "bg-kind-music/15",
  podcast: "bg-kind-podcast/15",
  place: "bg-kind-place/15",
  service: "bg-kind-service/15",
  supermarket_product: "bg-kind-grocery/15",
  clothing: "bg-kind-clothing/15",
  recipe: "bg-kind-recipe/15",
  electronics: "bg-kind-electronics/15",
};

/** A collection's cover: its emoji, large, on a wash of its main type's colour (that type's icon when there's no emoji). */
export function CollectionCover({ emoji, kinds, className, size = "md" }: { emoji: string | null; kinds: PickKind[]; className?: string; size?: "md" | "lg" }) {
  const kind = kinds[0] ?? "supermarket_product";
  return (
    <div className={cn("flex items-center justify-center", KIND_TINT[kind], className)} aria-hidden>
      {emoji ? (
        <span className={cn("leading-none drop-shadow-sm", size === "lg" ? "text-8xl sm:text-9xl" : "text-6xl")}>{emoji}</span>
      ) : (
        <KindIcon kind={kind} className={cn("text-foreground/60", size === "lg" ? "h-20 w-20" : "h-12 w-12")} strokeWidth={1.25} />
      )}
    </div>
  );
}

export const picksLabel = (n: number) => `${n.toLocaleString()} ${n === 1 ? "pick" : "picks"}`;

/** A collection in the index: its mosaic, names in both languages, what's inside. */
export function CollectionCard({ collection: c, locked, large }: { collection: CollectionSummary; locked: boolean; large?: boolean }) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
      <div className="relative">
        <CollectionCover emoji={c.emoji} kinds={c.kinds} className={large ? "aspect-[16/9]" : "aspect-[2/1]"} size={large ? "lg" : "md"} />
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
      <div className={cn("animate-pulse bg-muted", large ? "aspect-[16/9]" : "aspect-[2/1]")} />
      <div className="space-y-2 p-4 sm:p-5">
        <div className="h-5 w-2/3 animate-pulse rounded bg-muted" />
        <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
        <div className="h-4 w-full animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}
