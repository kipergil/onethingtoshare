import { Link } from "wouter";
import { categoryLabel } from "@shared/categories";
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
