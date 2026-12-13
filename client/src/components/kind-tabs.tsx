import { Link } from "wouter";
import { FILTER_KIND_ORDER, type PickKind } from "@shared/enums";
import { kindChip, kindPlural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { KindIcon } from "./kind-icon";

/**
 * "Everything" (or "Your feed") plus a compact chip per kind, wrapping onto as many rows as
 * needed so every kind is visible without scrolling; `kinds` limits them to a member's choice.
 */
export function KindTabs({
  active,
  kinds = FILTER_KIND_ORDER,
  allLabel = "Everything",
  trailing,
  keep = "",
}: {
  active?: PickKind;
  kinds?: readonly PickKind[];
  allLabel?: string;
  trailing?: React.ReactNode;
  /** A query string carried over to every tab (search words and flags). */
  keep?: string;
}) {
  const withKeep = (path: string) => (keep ? `${path}?${keep}` : path);
  const item = (href: string, label: React.ReactNode, on: boolean, key: string) => (
    <Link
      key={key}
      href={href}
      aria-current={on ? "page" : undefined}
      className={cn(
        "inline-flex min-h-7 shrink-0 items-center gap-1 rounded-full border px-2 text-xs font-medium active:scale-[0.97] sm:min-h-8 sm:px-2.5 sm:text-[0.8rem]",
        on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-paper text-foreground/80 hover:border-foreground/40",
      )}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Kinds" className="flex flex-wrap gap-1 sm:gap-1.5">
      {item(withKeep("/"), allLabel, !active, "all")}
      {(active && !kinds.includes(active) ? [...kinds, active] : kinds).map((k) =>
        item(
          withKeep(`/kind/${k}`),
          <>
            <KindIcon kind={k} className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span className="sr-only sm:not-sr-only">{kindPlural(k)}</span>
            <span aria-hidden className="sm:hidden">{kindChip(k)}</span>
          </>,
          active === k,
          k,
        ),
      )}
      {trailing}
    </nav>
  );
}
