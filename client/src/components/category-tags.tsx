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
export function CategoryFilter({ kind, active }: { kind: PickKind; active?: string }) {
  const item = (href: string, label: string, on: boolean, key: string) => (
    <Link
      key={key}
      href={href}
      aria-current={on ? "page" : undefined}
      className={cn(
        "inline-flex min-h-8 shrink-0 items-center rounded-full border px-3 text-[0.8rem] font-medium active:scale-[0.97]",
        on ? "border-accent bg-accent/10 text-accent" : "border-border bg-paper text-foreground/75 hover:border-foreground/40",
      )}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Categories" className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
      {item(`/kind/${kind}`, "All", !active, "all")}
      {PICK_CATEGORIES[kind].map(([value, label]) => item(categoryHref(kind, value), label, active === value, value))}
    </nav>
  );
}
