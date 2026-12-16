import { ChevronLeft, ChevronRight } from "lucide-react";
import { track } from "@/lib/analytics";
import { useEffect } from "react";
import { Link, useLocation } from "wouter";
import { categoryLabel } from "@shared/categories";
import { isPickKind } from "@shared/enums";
import { readSort } from "@/lib/feed-search";
import { Button } from "@/components/ui/button";
import { kindPlural } from "@/lib/format";
import { cameFrom } from "@/lib/nav-memory";
import { useAdjacent } from "@/lib/queries";
import { cn } from "@/lib/utils";

/** The tag of the feed the reader opened this item from (/kind/place?category=bakery), if it's this item's type. */
export function tagFromFeed(from: string | null, kind: string): string | null {
  if (!from) return null;
  const url = new URL(from, "https://x.invalid");
  return url.pathname === `/kind/${kind}` ? url.searchParams.get("category") : null;
}

/** The order of the feed the reader opened this item from (?sort=title), "best" otherwise. */
export function sortFromFeed(from: string | null) {
  return readSort(from ? new URL(from, "https://x.invalid").search : "");
}

const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

/**
 * Previous / Next through the items of the same type and tag, in feed order. Steps replace the
 * page in history, so Back still returns to the list the reader came from. ← and → keys work too.
 */
export function PickStepper({ id, kind, className }: { id: string; kind: string; className?: string }) {
  const [, navigate] = useLocation();
  const from = cameFrom();
  const adjacent = useAdjacent(id, tagFromFeed(from, kind), sortFromFeed(from));
  const { prev, next, category } = adjacent.data ?? {};

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || typing(e.target)) return;
      const to = e.key === "ArrowLeft" ? prev : e.key === "ArrowRight" ? next : null;
      if (!to) return;
      track("step", { direction: e.key === "ArrowLeft" ? "prev" : "next", input: "keyboard" });
      navigate(`/p/${to.id}`, { replace: true });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prev, next, navigate]);

  // Shown at once, greyed out until the neighbours are known; gone only when there are none.
  if (adjacent.data && !prev && !next) return null;
  const scope = isPickKind(kind) && adjacent.data ? `${kindPlural(kind)}${category ? ` · ${categoryLabel(kind, category)}` : ""}` : null;
  const step = (to: typeof prev, dir: "prev" | "next") => {
    const label = dir === "prev" ? "Previous" : "Next";
    const Icon = dir === "prev" ? ChevronLeft : ChevronRight;
    return to ? (
      <Button asChild variant="outline" size="sm" className="min-w-0 flex-1 rounded-full sm:flex-none">
        <Link href={`/p/${to.id}`} replace onClick={() => track("step", { direction: dir, input: "button" })} aria-label={`${label}: ${to.title}`} title={to.title}>
          {dir === "prev" ? <Icon aria-hidden /> : null}
          {label}
          {dir === "next" ? <Icon aria-hidden /> : null}
        </Link>
      </Button>
    ) : (
      <Button variant="outline" size="sm" disabled aria-busy={adjacent.isPending || undefined} className="min-w-0 flex-1 rounded-full sm:flex-none">
        {dir === "prev" ? <Icon aria-hidden /> : null}
        {label}
        {dir === "next" ? <Icon aria-hidden /> : null}
      </Button>
    );
  };
  return (
    <nav aria-label={scope ? `Browse ${scope}` : "Browse"} className={cn("flex items-center gap-2", className)}>
      {step(prev, "prev")}
      {scope ? <span className="hidden truncate px-1 text-center text-xs text-muted-foreground sm:inline">{scope}</span> : <span aria-hidden className="hidden sm:inline" />}
      {step(next, "next")}
    </nav>
  );
}
