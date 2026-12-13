import { Images } from "lucide-react";
import { Link } from "wouter";
import { imageSrc } from "@shared/images";
import type { Pick } from "@shared/types";
import { cardLabel, nameOf, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MemberAvatar } from "./member-avatar";
import { CategoryTags } from "./category-tags";
import { PickCover } from "./pick-cover";

/** Where a pick's own page lives. */
export const pickHref = (id: string) => `/p/${id}`;

/** The cover a pick shows: the member's first photo, else the link's picture, else a typographic cover. */
export function coverOf(pick: Pick, width: number) {
  const photos = pick.images ?? [];
  return photos[0] ? imageSrc(photos[0], width) : pick.image_url;
}

/**
 * A compact card: a square cover that always shows the whole picture, then the label,
 * title, maker and the first lines of the note. The whole card opens the pick's page;
 * the member link and the actions sit above that link so they stay tappable.
 */
export function PickCard({
  pick,
  index,
  showMember = true,
  size = "default",
  actions,
}: {
  pick: Pick;
  index: number;
  showMember?: boolean;
  size?: "default" | "large";
  actions?: React.ReactNode;
}) {
  const large = size === "large";
  const extraPhotos = Math.max(0, (pick.images?.length ?? 0) - 1);
  return (
    <article className="group relative flex min-w-0 gap-3 rounded-xl bg-card p-3 text-card-foreground transition-shadow hover:shadow-md sm:gap-4 sm:p-4">
      <PickCover
        kind={pick.kind}
        title={pick.title}
        creator={pick.creator}
        imageUrl={coverOf(pick, 480)}
        className={cn("aspect-square shrink-0 self-start rounded-md", large ? "w-28 sm:w-36" : "w-24 sm:w-28")}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2">
          <span className="font-display text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground tabular-nums">
            {cardLabel(index, pick.kind)}
          </span>
          {pick.status === "draft" ? <span className="label-caps rounded-full bg-accent/10 px-2 py-0.5 text-accent">Draft</span> : null}
          {extraPhotos ? (
            <span className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums" aria-label={`${extraPhotos + 1} photos`}>
              <Images className="h-3.5 w-3.5" aria-hidden />
              {extraPhotos + 1}
            </span>
          ) : null}
        </div>
        <h3 className={cn("mt-1 line-clamp-2 break-words font-display font-semibold leading-tight tracking-tight", large ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl")}>
          {/* The stretched link: its ::after covers the whole card. */}
          <Link href={pickHref(pick.id)} className="rounded-sm after:absolute after:inset-0 after:rounded-xl after:content-['']">
            {pick.title}
          </Link>
        </h3>
        {pick.creator ? <p className="truncate text-sm text-foreground/75">{pick.creator}</p> : null}
        {pick.note ? <p className="mt-1.5 line-clamp-2 text-sm text-foreground/90">{pick.note}</p> : null}
        <CategoryTags kind={pick.kind} categories={pick.categories} max={3} className="mt-2" />
        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          {showMember ? (
            <Link
              href={`/u/${pick.member.username}`}
              className="relative z-raised inline-flex min-w-0 items-center gap-2 rounded-full pr-2 text-sm hover:text-accent"
            >
              <MemberAvatar member={pick.member} className="h-6 w-6 text-[0.65rem]" />
              <span className="truncate font-medium">{nameOf(pick.member)}</span>
            </Link>
          ) : (
            <span />
          )}
          <div className="flex shrink-0 items-center gap-1">
            <time dateTime={pick.date_created} className="label-caps text-muted-foreground tabular-nums">
              {shortDate(pick.date_created)}
            </time>
            {actions ? <div className="relative z-raised flex items-center">{actions}</div> : null}
          </div>
        </div>
      </div>
    </article>
  );
}
