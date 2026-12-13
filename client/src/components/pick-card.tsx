import { Images } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { PICK_KIND_CREATOR } from "@shared/enums";
import { imageSrc } from "@shared/images";
import type { Pick } from "@shared/types";
import { kindLabel, nameOf, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CategoryTags } from "./category-tags";
import { KindIcon } from "./kind-icon";
import { MemberAvatar } from "./member-avatar";
import { MyOneBadge } from "./my-one";
import { KIND_BG, PickCover } from "./pick-cover";

/** Where a pick's own page lives. */
export const pickHref = (id: string) => `/p/${id}`;

/** The one grid every list of cards uses. */
export const PICK_GRID = "grid gap-4 sm:grid-cols-2 xl:grid-cols-3";

/** The cover a pick shows: the member's first photo, else the link's picture, else a typographic cover. */
export function coverOf(pick: Pick, width: number) {
  const photos = pick.images ?? [];
  return photos[0] ? imageSrc(photos[0], width) : pick.image_url;
}

/**
 * Text cut to a few lines, with "more" / "less" only when it actually overflows.
 * The toggle sits above the card's stretched link, so it never opens the pick.
 */
export function ExpandableText({ text, lines = 3, className }: { text: string; lines?: 2 | 3 | 4; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const check = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    check();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, open]);
  const clamp = { 2: "line-clamp-2", 3: "line-clamp-3", 4: "line-clamp-4" }[lines];
  return (
    <div className={className}>
      <p ref={ref} className={cn("whitespace-pre-line break-words text-sm text-foreground/90", !open && clamp)}>
        {text}
      </p>
      {overflows || open ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen((o) => !o);
          }}
          className="relative z-raised mt-0.5 rounded-sm text-sm font-semibold text-accent underline-offset-4 hover:underline active:opacity-70"
        >
          {open ? "less" : "more"}
        </button>
      ) : null}
    </div>
  );
}

/**
 * A card: the cover across the top (always the whole picture), the kind and tags right
 * under it, then title, maker and the note (cut short with more/less), and who shared it
 * when. The whole card opens the pick's page; the member link, more/less and the actions
 * sit above that link so they stay tappable.
 */
export function PickCard({
  pick,
  showMember = true,
  actions,
}: {
  pick: Pick;
  /** Kept for callers that number their lists; the card no longer shows it. */
  index?: number;
  showMember?: boolean;
  actions?: React.ReactNode;
}) {
  const photos = pick.images?.length ?? 0;
  const by = PICK_KIND_CREATOR[pick.kind];
  const cover = coverOf(pick, 640);
  // No picture (or one that won't load): no cover area at all — the card starts with its text.
  const [broken, setBroken] = useState(false);
  const showCover = Boolean(cover) && !broken;
  const badge =
    pick.status === "draft" ? (
      <span className={cn("label-caps rounded-full bg-background/90 px-2 py-0.5 text-accent", showCover ? "absolute left-2 top-2" : "border border-border")}>Draft</span>
    ) : (
      <MyOneBadge pick={pick} className={showCover ? "absolute left-2 top-2 max-w-[calc(100%-4.5rem)]" : "max-w-full"} />
    );
  return (
    <article className="group relative flex min-w-0 flex-col overflow-hidden rounded-xl bg-card text-card-foreground shadow-sm transition-shadow hover:shadow-md">
      {showCover ? (
      <div className="relative" data-testid="card-cover">
        <PickCover kind={pick.kind} title={pick.title} creator={pick.creator} imageUrl={cover} onError={() => setBroken(true)} className="aspect-[3/2] w-full" plain />
        {badge}
        {photos > 1 ? (
          <span
            className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-background/90 px-2 py-0.5 text-xs font-medium tabular-nums"
            aria-label={`${photos} photos`}
          >
            <Images className="h-3.5 w-3.5" aria-hidden />
            {photos}
          </span>
        ) : null}
      </div>

      ) : null}

      <div className="flex flex-1 flex-col p-4">
        {showCover ? null : <div className="mb-2 flex empty:hidden">{badge}</div>}
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold text-kind-ink",
              KIND_BG[pick.kind],
            )}
          >
            <KindIcon kind={pick.kind} className="h-3.5 w-3.5" strokeWidth={2} />
            {kindLabel(pick.kind)}
          </span>
          <CategoryTags kind={pick.kind} categories={pick.categories} max={3} className="contents" />
        </div>

        <h3 className="mt-2.5 line-clamp-2 break-words font-display text-xl font-semibold leading-tight tracking-tight sm:text-2xl">
          {/* The stretched link: its ::after covers the whole card. */}
          <Link href={pickHref(pick.id)} className="rounded-sm after:absolute after:inset-0 after:rounded-xl after:content-['']">
            {pick.title}
          </Link>
        </h3>
        {pick.creator ? (
          <p className="mt-0.5 truncate text-sm text-foreground/75">
            <span className="text-muted-foreground">{by.label}:</span> {pick.creator}
          </p>
        ) : null}
        {pick.note ? <ExpandableText text={pick.note} className="mt-2" /> : null}

        <div className="min-h-3 flex-1" />
        <div className="flex items-end justify-between gap-3 border-t border-border/70 pt-3">
          {showMember ? (
            <Link
              href={`/u/${pick.member.username}`}
              className="relative z-raised inline-flex min-w-0 items-center gap-2 rounded-md hover:text-accent"
            >
              <MemberAvatar member={pick.member} className="h-8 w-8 shrink-0 text-xs" />
              <span className="min-w-0 leading-tight">
                <span className="block break-words text-sm font-semibold">{nameOf(pick.member)}</span>
                <span className="block break-all text-xs text-muted-foreground">@{pick.member.username}</span>
              </span>
            </Link>
          ) : (
            <span />
          )}
          <div className="flex shrink-0 items-center gap-1">
            <time dateTime={pick.date_created} className="text-xs text-muted-foreground tabular-nums">
              {shortDate(pick.date_created)}
            </time>
            {actions ? <div className="relative z-raised flex items-center">{actions}</div> : null}
          </div>
        </div>
      </div>
    </article>
  );
}
