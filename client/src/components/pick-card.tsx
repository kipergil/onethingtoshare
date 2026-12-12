import { ExternalLink, MapPin } from "lucide-react";
import { Link } from "wouter";
import type { Pick } from "@shared/types";
import { cardLabel, nameOf } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MemberAvatar } from "./member-avatar";
import { PickCover } from "./pick-cover";

/** The card from the poster: cover on the left, "01 / FILM" with a hairline, serif title, maker, note. */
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
  return (
    <article className="group flex min-w-0 gap-4 rounded-xl bg-card p-4 text-card-foreground sm:gap-6 sm:p-6">
      <PickCover
        kind={pick.kind}
        title={pick.title}
        creator={pick.creator}
        imageUrl={pick.image_url}
        className={cn("shrink-0 rounded-sm shadow-sm", large ? "aspect-[3/4] w-28 sm:w-40" : "aspect-[3/4] w-24 sm:w-32")}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3">
          <span className="font-display text-sm font-semibold uppercase tracking-[0.12em] tabular-nums">{cardLabel(index, pick.kind)}</span>
          <span className="rule" />
          {pick.status === "draft" ? <span className="label-caps rounded-full bg-accent/10 px-2 py-0.5 text-accent">Draft</span> : null}
        </div>
        <h3
          className={cn(
            "mt-2 break-words font-display font-semibold leading-[1.05] tracking-tight",
            large ? "text-3xl sm:text-5xl" : "text-2xl sm:text-3xl",
          )}
        >
          {pick.title}
        </h3>
        {pick.creator ? <p className={cn("mt-1 text-foreground/80", large ? "text-lg" : "text-base")}>{pick.creator}</p> : null}
        {pick.note ? <p className={cn("mt-3 max-w-prose text-foreground/90", large ? "text-base sm:text-lg" : "text-sm sm:text-base")}>{pick.note}</p> : null}
        {pick.place || pick.link_url ? (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {pick.place ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" aria-hidden /> {pick.place}
              </span>
            ) : null}
            {pick.link_url ? (
              <a
                href={pick.link_url}
                target="_blank"
                rel="noopener noreferrer nofollow ugc"
                className="inline-flex items-center gap-1 underline-offset-4 hover:text-foreground hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden /> {new URL(pick.link_url).hostname.replace(/^www\./, "")}
              </a>
            ) : null}
          </div>
        ) : null}
        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          {showMember ? (
            <Link href={`/u/${pick.member.username}`} className="inline-flex min-w-0 items-center gap-2 rounded-full pr-2 text-sm hover:text-accent">
              <MemberAvatar member={pick.member} className="h-7 w-7 text-xs" />
              <span className="truncate font-medium">{nameOf(pick.member)}</span>
              <span className="hidden truncate text-muted-foreground sm:inline">@{pick.member.username}</span>
            </Link>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <span className="label-caps text-muted-foreground tabular-nums">{pick.season}</span>
            {actions}
          </div>
        </div>
      </div>
    </article>
  );
}
