import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import { categoryLabel, PICK_CATEGORIES } from "@shared/categories";
import { PICK_KINDS, type PickKind } from "@shared/enums";
import { parseFeedFilters, toFeedFilters, type FeedSelection } from "@shared/feed";
import { Button } from "@/components/ui/button";
import { kindPlural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { KindIcon } from "./kind-icon";

/** What the panel starts from: the saved choice, or every kind when there is none. */
export function startingSelection(saved: readonly string[]): FeedSelection {
  const sel = parseFeedFilters(saved);
  return Object.keys(sel).length ? sel : Object.fromEntries(PICK_KINDS.map((k) => [k, []]));
}

/** Show or hide a kind. Hiding forgets its tags; showing it again shows all of it. */
export function toggleKind(sel: FeedSelection, kind: PickKind): FeedSelection {
  const next = { ...sel };
  if (next[kind] !== undefined) delete next[kind];
  else next[kind] = [];
  return next;
}

/** Narrow a shown kind to a tag, or widen it again. No tags left means the whole kind. */
export function toggleTag(sel: FeedSelection, kind: PickKind, tag: string): FeedSelection {
  const tags = sel[kind] ?? [];
  return { ...sel, [kind]: tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag] };
}

/**
 * The home feed's settings: which kinds it shows and, within a kind, optionally only some
 * of its tags. Nothing is saved until "Save".
 */
export function FeedCustomizer({
  saved,
  saving,
  error,
  onSave,
  onClose,
  closeLabel = "Cancel",
}: {
  closeLabel?: string;
  saved: readonly string[];
  saving?: boolean;
  error?: string | null;
  onSave: (entries: string[]) => void;
  onClose: () => void;
}) {
  const [sel, setSel] = useState<FeedSelection>(() => startingSelection(saved));
  const [open, setOpen] = useState<PickKind | null>(null);
  const shown = PICK_KINDS.filter((k) => sel[k] !== undefined);

  return (
    <section aria-labelledby="customize-title" className="rounded-xl border border-border bg-paper p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="customize-title" className="font-display text-xl font-semibold tracking-tight">
          Customize your feed
        </h2>
        <span className="text-xs text-muted-foreground tabular-nums">
          {shown.length} of {PICK_KINDS.length} types
        </span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Pick the types your home feed shows. Narrow a type to some of its tags if you like.</p>

      <ul className="mt-4 divide-y divide-border">
        {PICK_KINDS.map((k) => {
          const on = sel[k] !== undefined;
          const tags = sel[k] ?? [];
          const expanded = open === k && on;
          return (
            <li key={k} className="py-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => setSel((s) => toggleKind(s, k))}
                  className={cn(
                    "inline-flex min-h-10 flex-1 items-center gap-2.5 rounded-lg px-2 text-left text-sm font-medium hover:bg-muted/60 active:scale-[0.99]",
                    !on && "text-muted-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded border",
                      on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background",
                    )}
                    aria-hidden
                  >
                    {on ? <Check className="h-3.5 w-3.5" /> : null}
                  </span>
                  <KindIcon kind={k} className="h-4 w-4" strokeWidth={1.5} />
                  {kindPlural(k)}
                </button>
                {on ? (
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-label={`Choose ${kindPlural(k)} tags`}
                    onClick={() => setOpen(expanded ? null : k)}
                    className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-semibold text-muted-foreground hover:bg-muted/60 hover:text-foreground active:scale-[0.97]"
                  >
                    <span className="max-w-[9rem] truncate">{tags.length ? tags.map((t) => categoryLabel(k, t)).join(", ") : "All tags"}</span>
                    <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 transition-transform", expanded && "rotate-180")} aria-hidden />
                  </button>
                ) : null}
              </div>
              {expanded ? (
                <ul className="flex flex-wrap gap-1.5 pb-1 pl-9 pt-2" aria-label={`${kindPlural(k)} tags`}>
                  {PICK_CATEGORIES[k].map(([value, label]) => {
                    const picked = tags.includes(value);
                    return (
                      <li key={value}>
                        <button
                          type="button"
                          aria-pressed={picked}
                          onClick={() => setSel((s) => toggleTag(s, k, value))}
                          className={cn(
                            "inline-flex min-h-8 items-center gap-1 rounded-full border px-3 text-[0.8rem] font-medium active:scale-[0.97]",
                            picked ? "border-accent bg-accent/10 text-accent" : "border-border bg-background text-foreground/75 hover:border-foreground/40",
                          )}
                        >
                          {picked ? <Check className="h-3 w-3" aria-hidden /> : null}
                          {label}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>

      {error ? (
        <p className="mt-3 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button type="button" className="rounded-full" disabled={shown.length === 0 || saving} onClick={() => onSave(toFeedFilters(sel))}>
          {saving ? "Saving…" : "Save"}
        </Button>
        <Button type="button" variant="ghost" className="rounded-full" onClick={onClose}>
          {closeLabel}
        </Button>
        <Button
          type="button"
          variant="link"
          className="ml-auto px-0 text-muted-foreground"
          disabled={saving}
          onClick={() => onSave([])}
        >
          Show everything
        </Button>
      </div>
      {shown.length === 0 ? <p className="mt-2 text-xs text-muted-foreground">Pick at least one type.</p> : null}
    </section>
  );
}
