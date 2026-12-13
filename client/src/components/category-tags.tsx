import { useState } from "react";
import { Link } from "wouter";
import { categoryLabel, PICK_CATEGORIES } from "@shared/categories";
import type { PickKind } from "@shared/enums";
import { cn } from "@/lib/utils";

/** The feed of one kind, narrowed to one category. */
export const categoryHref = (kind: PickKind, value: string) => `/kind/${kind}?category=${encodeURIComponent(value)}`;

const TAG = "inline-flex items-center rounded-full border border-border bg-paper px-2.5 font-medium text-foreground/75";

/**
 * A pick's categories as tags. On a card they're plain text (the whole card is a link) and
 * capped at `max` with a "+n"; on the item page they link to the kind's feed for that category.
 */
export function CategoryTags({
  kind,
  categories,
  max,
  linked = false,
  className,
}: {
  kind: PickKind;
  categories: string[] | undefined;
  max?: number;
  linked?: boolean;
  className?: string;
}) {
  if (!categories?.length) return null;
  const shown = max ? categories.slice(0, max) : categories;
  const more = categories.length - shown.length;
  return (
    <ul className={cn("flex flex-wrap gap-1.5", className)} aria-label="Categories">
      {shown.map((value) => (
        <li key={value}>
          {linked ? (
            <Link href={categoryHref(kind, value)} className={cn(TAG, "min-h-8 text-sm hover:border-foreground/40 hover:text-foreground active:scale-[0.97]")}>
              {categoryLabel(kind, value)}
            </Link>
          ) : (
            <span className={cn(TAG, "py-0.5 text-xs")}>{categoryLabel(kind, value)}</span>
          )}
        </li>
      ))}
      {more > 0 ? (
        <li className="self-center text-xs text-muted-foreground tabular-nums" aria-label={`${more} more`}>
          +{more}
        </li>
      ) : null}
    </ul>
  );
}

/** "All" plus every category of a kind, as a scrollable row of filters for the feed. */
/** How many of a kind's tags the filter shows before "+N more". */
export const TAGS_SHOWN = 8;

/**
 * The tag filter under a kind's tab: wraps rather than scrolls, and starts with the first few
 * tags plus "+N more", so the row stays short. The chosen tag is always shown.
 */
export function CategoryFilter({ kind, active, keep = "" }: { kind: PickKind; active?: string; keep?: string }) {
  const withKeep = (href: string) => (keep ? `${href}${href.includes("?") ? "&" : "?"}${keep}` : href);
  const [open, setOpen] = useState(false);
  const all = PICK_CATEGORIES[kind];
  const first = all.slice(0, TAGS_SHOWN);
  const chosen = active && !first.some(([v]) => v === active) ? all.filter(([v]) => v === active) : [];
  const shown = open ? all : [...first, ...chosen];
  const hidden = all.length - shown.length;
  const item = (href: string, label: string, on: boolean, key: string) => (
    <Link
      key={key}
      href={href}
      aria-current={on ? "page" : undefined}
      className={cn(
        "inline-flex min-h-7 shrink-0 items-center rounded-full border px-2.5 text-xs font-medium active:scale-[0.97]",
        on ? "border-accent bg-accent/10 text-accent" : "border-border bg-paper text-foreground/75 hover:border-foreground/40",
      )}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Categories" className="flex flex-wrap gap-1">
      {item(withKeep(`/kind/${kind}`), "All", !active, "all")}
      {shown.map(([value, label]) => item(withKeep(categoryHref(kind, value)), label, active === value, value))}
      {hidden > 0 || open ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="inline-flex min-h-7 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold text-accent hover:bg-accent/10 active:scale-[0.97]"
        >
          {open ? "Fewer" : <span className="tabular-nums">+{hidden} more</span>}
        </button>
      ) : null}
    </nav>
  );
}
