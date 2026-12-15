import * as Dialog from "@radix-ui/react-dialog";
import { Check, Image as ImageIcon, Link2, Search as SearchIcon, Star, X } from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";
import { categoryLabel, PICK_CATEGORIES } from "@shared/categories";
import { FEED_SORTS, FEED_SORT_LABELS, FILTER_KIND_ORDER, type PickKind } from "@shared/enums";
import { toggleKind, toggleTag } from "@shared/feed";
import { kindPlural } from "@/lib/format";
import { emptySearch, type FeedFlag, type FeedSearchState } from "@/lib/feed-search";
import { cn } from "@/lib/utils";
import { KindIcon } from "./kind-icon";

export const FLAG_OPTIONS: ReadonlyArray<readonly [FeedFlag, typeof ImageIcon, string]> = [
  ["img", ImageIcon, "With a picture"],
  ["link", Link2, "With a link"],
  ["top", Star, "Top things only"],
];

type Facet = "type" | "tags" | "only" | "sort";

const ROW = "flex min-h-11 w-full items-center gap-3 rounded-lg px-2.5 text-left text-[0.95rem] hover:bg-muted/60 active:scale-[0.99]";

function Box({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-5 w-5 shrink-0 items-center justify-center rounded-[0.35rem] border",
        on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background",
      )}
    >
      {on ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
    </span>
  );
}

/**
 * The feed's filters in one sheet, like a shop's: a rail of facets (Type, Tags, Only show) and
 * the chosen facet's options, any number of them at once. Nothing applies until "Show N picks";
 * closing it drops the changes. The page owns the draft and counts it, so the button stays live.
 */
export function FilterSheet({
  open,
  onOpenChange,
  draft,
  onDraft,
  total,
  counting,
  onApply,
  signedIn,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  draft: FeedSearchState;
  onDraft: (next: FeedSearchState) => void;
  /** How many the draft finds, once known. */
  total?: number;
  counting?: boolean;
  onApply: () => void;
  signedIn?: boolean;
}) {
  const [facet, setFacet] = useState<Facet>("type");
  const [find, setFind] = useState("");
  const sel = draft.sel;
  const picked = FILTER_KIND_ORDER.filter((k) => sel[k] !== undefined);
  const tagCount = picked.reduce((n, k) => n + sel[k]!.length, 0);
  const flagCount = FLAG_OPTIONS.filter(([f]) => draft[f]).length;
  const sorted = draft.sort !== "best";
  const any = picked.length + flagCount > 0 || sorted;
  const set = (changes: Partial<FeedSearchState>) => onDraft({ ...draft, ...changes });

  const facets: ReadonlyArray<readonly [Facet, string, number]> = [
    ["type", "Type", picked.length],
    ["tags", "Tags", tagCount],
    ["only", "Only show", flagCount],
    ["sort", "Sort by", sorted ? 1 : 0],
  ];

  const needle = find.trim().toLowerCase();
  const tagKinds = picked.length ? picked : FILTER_KIND_ORDER;
  const tagGroups = tagKinds
    .map((k) => [k, PICK_CATEGORIES[k].filter(([, label]) => !needle || label.toLowerCase().includes(needle))] as const)
    .filter(([, tags]) => tags.length > 0);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(o) => {
        if (o) {
          setFacet("type");
          setFind("");
        }
        onOpenChange(o);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-overlay bg-foreground/40 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          className={cn(
            "fixed inset-x-0 bottom-0 z-modal flex h-[88dvh] flex-col overflow-hidden rounded-t-xl border border-border bg-paper shadow-2xl",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-6",
            "sm:inset-auto sm:left-1/2 sm:top-1/2 sm:h-[min(42rem,85dvh)] sm:w-[min(44rem,calc(100vw-2.5rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl",
          )}
        >
          <div className="flex items-center justify-between border-b border-border py-2.5 pl-5 pr-2.5">
            <Dialog.Title className="type-section-title">Filters</Dialog.Title>
            <Dialog.Description className="sr-only">Pick any number of types, tags and options, then show the results.</Dialog.Description>
            <Dialog.Close
              aria-label="Close filters"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground active:scale-95"
            >
              <X className="h-5 w-5" aria-hidden />
            </Dialog.Close>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-[7.5rem_minmax(0,1fr)] sm:grid-cols-[10rem_minmax(0,1fr)]">
            <div role="tablist" aria-orientation="vertical" aria-label="Filter by" className="space-y-1 overflow-y-auto border-r border-border bg-background p-1.5">
              {facets.map(([id, label, n]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`facet-${id}`}
                  aria-selected={facet === id}
                  aria-controls="filter-pane"
                  onClick={() => {
                    setFacet(id);
                    setFind("");
                  }}
                  className={cn(
                    "flex min-h-12 w-full items-center justify-between gap-1 rounded-lg px-2.5 text-left text-sm font-semibold",
                    facet === id ? "bg-paper text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {label}
                  {n ? (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[0.7rem] tabular-nums text-accent-foreground">
                      {n}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>

            <div role="tabpanel" id="filter-pane" aria-labelledby={`facet-${facet}`} className="min-h-0 overflow-y-auto overscroll-contain p-2 sm:p-3">
              {facet === "type" ? (
                <>
                  {FILTER_KIND_ORDER.map((k) => {
                    const on = sel[k] !== undefined;
                    const tags = sel[k] ?? [];
                    return (
                      <button key={k} type="button" role="checkbox" aria-checked={on} onClick={() => set({ sel: toggleKind(sel, k) })} className={ROW}>
                        <Box on={on} />
                        <KindIcon kind={k} className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                        <span className="flex-1">{kindPlural(k)}</span>
                        {tags.length ? <span className="text-xs text-muted-foreground tabular-nums">{tags.length} {tags.length === 1 ? "tag" : "tags"}</span> : null}
                      </button>
                    );
                  })}
                  <p className="px-2.5 pt-3 text-xs text-muted-foreground">
                    Pick none for every type.
                    {signedIn ? (
                      <>
                        {" "}
                        Your home feed's own choice is in{" "}
                        <Link href="/feed-settings" className="font-semibold text-accent underline-offset-4 hover:underline">
                          Customize feed
                        </Link>
                        .
                      </>
                    ) : null}
                  </p>
                </>
              ) : null}

              {facet === "tags" ? (
                <>
                  <div className="relative mb-1">
                    <label htmlFor="filter-tag-search" className="sr-only">
                      Find a tag
                    </label>
                    <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <input
                      id="filter-tag-search"
                      type="search"
                      value={find}
                      onChange={(e) => setFind(e.target.value)}
                      placeholder="Find a tag"
                      autoComplete="off"
                      className="h-10 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-base [&::-webkit-search-cancel-button]:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>
                  {tagCount ? (
                    <ul className="flex flex-wrap gap-1.5 px-1 py-2" aria-label="Chosen tags">
                      {picked.flatMap((k) =>
                        sel[k]!.map((t) => (
                          <li key={`${k}:${t}`}>
                            <button
                              type="button"
                              onClick={() => set({ sel: toggleTag(sel, k, t) })}
                              aria-label={`Remove ${categoryLabel(k, t)}`}
                              className="inline-flex min-h-8 items-center gap-1 rounded-full bg-accent/10 pl-3 pr-1.5 text-[0.8rem] font-semibold text-accent hover:bg-accent/15 active:scale-[0.97]"
                            >
                              {categoryLabel(k, t)}
                              <X className="h-3.5 w-3.5" aria-hidden />
                            </button>
                          </li>
                        )),
                      )}
                    </ul>
                  ) : null}
                  {picked.length ? null : <p className="px-2.5 pb-1 pt-1 text-xs text-muted-foreground">Every type's tags. Pick types first for a shorter list.</p>}
                  {tagGroups.length ? (
                    tagGroups.map(([k, tags]) => <TagGroup key={k} kind={k} tags={tags} chosen={sel[k] ?? []} onToggle={(t) => set({ sel: toggleTag(sel, k, t) })} />)
                  ) : (
                    <p className="px-2.5 py-3 text-sm text-muted-foreground">No tag called “{find.trim()}”.</p>
                  )}
                </>
              ) : null}

              {facet === "only" ? (
                <>
                  {FLAG_OPTIONS.map(([f, Icon, label]) => (
                    <button key={f} type="button" role="switch" aria-checked={draft[f]} onClick={() => set({ [f]: !draft[f] })} className={ROW}>
                      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="flex-1">{label}</span>
                      <span
                        aria-hidden
                        className={cn(
                          "relative h-6 w-10 shrink-0 rounded-full transition-colors",
                          draft[f] ? "bg-primary" : "bg-border",
                          "after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-paper after:transition-transform",
                          draft[f] && "after:translate-x-4",
                        )}
                      />
                    </button>
                  ))}
                  <p className="px-2.5 pt-3 text-xs text-muted-foreground">A thing must match every option that's on.</p>
                </>
              ) : null}

              {facet === "sort" ? (
                <div role="radiogroup" aria-label="Sort by">
                  {FEED_SORTS.map((s) => (
                    <button key={s} type="button" role="radio" aria-checked={draft.sort === s} onClick={() => set({ sort: s })} className={ROW}>
                      <span
                        aria-hidden
                        className={cn(
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                          draft.sort === s ? "border-primary" : "border-border bg-background",
                        )}
                      >
                        {draft.sort === s ? <span className="h-2.5 w-2.5 rounded-full bg-primary" /> : null}
                      </span>
                      <span className="flex-1">{FEED_SORT_LABELS[s]}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-3 border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              disabled={!any}
              onClick={() => onDraft({ ...emptySearch(), q: draft.q })}
              className="min-h-11 px-1 text-sm font-semibold text-accent underline-offset-4 hover:underline disabled:pointer-events-none disabled:opacity-40"
            >
              Clear all
            </button>
            <button
              type="button"
              onClick={onApply}
              aria-busy={counting || undefined}
              className={cn(
                "ml-auto inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-[0.95rem] font-semibold text-primary-foreground hover:bg-primary/90 active:scale-[0.98]",
                counting && "opacity-80",
              )}
            >
              {total === undefined ? "Show results" : `Show ${total.toLocaleString("en-GB")} ${total === 1 ? "thing" : "things"}`}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function TagGroup({
  kind,
  tags,
  chosen,
  onToggle,
}: {
  kind: PickKind;
  tags: ReadonlyArray<readonly [string, string]>;
  chosen: readonly string[];
  onToggle: (tag: string) => void;
}) {
  return (
    <section aria-label={`${kindPlural(kind)} tags`}>
      <h3 className="sticky top-0 z-raised -mx-2 flex items-center gap-1.5 bg-paper px-4 pb-1 pt-3 text-xs font-semibold text-muted-foreground sm:-mx-3 sm:px-5">
        <KindIcon kind={kind} className="h-3.5 w-3.5" strokeWidth={1.75} />
        {kindPlural(kind)}
      </h3>
      {tags.map(([value, label]) => {
        const on = chosen.includes(value);
        return (
          <button key={value} type="button" role="checkbox" aria-checked={on} onClick={() => onToggle(value)} className={ROW}>
            <Box on={on} />
            <span className="flex-1">{label}</span>
          </button>
        );
      })}
    </section>
  );
}
