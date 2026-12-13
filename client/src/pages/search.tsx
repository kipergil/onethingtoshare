import { Image as ImageIcon, Link2, Search as SearchIcon, Star, X } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { PICK_CATEGORIES, categoryLabel } from "@shared/categories";
import { FILTER_KIND_ORDER, type PickKind } from "@shared/enums";
import { EmptyState } from "@/components/empty-state";
import { KindIcon } from "@/components/kind-icon";
import { LoadMore } from "@/components/load-more";
import { PICK_GRID, PickCard } from "@/components/pick-card";
import { PickListSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { kindChip, kindLabel, kindPlural } from "@/lib/format";
import { useSearchPicks } from "@/lib/queries";
import { SEARCH_MAX, chosenKinds, isEmptySearch, readSearch, searchApiParams, toggleKind, toggleTag, writeSearch, type SearchState } from "@/lib/search";
import { cn } from "@/lib/utils";

const TAGS_SHOWN = 8;

/** A toggle chip: pressed state is announced, and shown as the dark filled chip. */
function Chip({ on, onClick, children, className }: { on: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium active:scale-[0.97]",
        on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-paper text-foreground/80 hover:border-foreground/40",
        className,
      )}
    >
      {children}
    </button>
  );
}

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="border-t border-border/70 pt-5">
      <h2 id={id} className="flex items-baseline gap-2 font-display text-xl font-semibold tracking-tight">
        <span className="label-caps text-accent tabular-nums">{n}</span>
        {title}
      </h2>
      {hint ? <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** A chosen type's tags: the first few, then "+N more" (a chosen tag always shows). */
function TypeTags({ kind, chosen, onToggle }: { kind: PickKind; chosen: string[]; onToggle: (tag: string) => void }) {
  const [open, setOpen] = useState(false);
  const all = PICK_CATEGORIES[kind];
  const shown = open ? all : all.filter(([v], i) => i < TAGS_SHOWN || chosen.includes(v));
  return (
    <div>
      <p className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold">
        <KindIcon kind={kind} className="h-4 w-4" aria-hidden />
        {kindPlural(kind)}
        <span className="font-normal text-muted-foreground">{chosen.length ? `· ${chosen.length} chosen` : "· any"}</span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {shown.map(([value]) => (
          <Chip key={value} on={chosen.includes(value)} onClick={() => onToggle(value)} className="min-h-7 px-2.5 text-xs sm:text-[0.8rem]">
            {categoryLabel(kind, value)}
          </Chip>
        ))}
        {all.length > TAGS_SHOWN ? (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="inline-flex min-h-7 items-center rounded-full border border-dashed border-border px-2.5 text-xs font-medium text-foreground/70 hover:border-foreground/40 active:scale-[0.97] sm:text-[0.8rem]"
          >
            {open ? "Fewer" : `+${all.length - shown.length} more`}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Search, step by step: words, then what kind of thing, then (for the types picked) which tags,
 * then flags — with a picture, with a link, top picks only. Everything lives in the URL, and the
 * results below update as the reader goes.
 */
export default function SearchPage() {
  const search = useSearch();
  const [, navigate] = useLocation();
  const state = useMemo(() => readSearch(search), [search]);
  const set = (next: SearchState) => {
    const qs = writeSearch(next);
    navigate(qs ? `/search?${qs}` : "/search", { replace: true });
  };

  // The box is typed into freely; the URL (and the results) follow after a short pause.
  const [text, setText] = useState(state.q);
  useEffect(() => setText(state.q), [state.q]);
  useEffect(() => {
    if (text.trim() === state.q.trim()) return;
    const t = setTimeout(() => set({ ...state, q: text }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const results = useSearchPicks(searchApiParams(state));
  const picks = results.data?.pages.flatMap((p) => p.picks) ?? [];
  const kinds = chosenKinds(state.types);
  const empty = isEmptySearch(state);

  return (
    <div className="container max-w-5xl py-10 sm:py-14">
      <p className="label-caps text-muted-foreground">Search</p>
      <h1 className="mt-2 font-display text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">Find what people vouch for</h1>

      <form
        role="search"
        className="relative mt-6"
        onSubmit={(e) => {
          e.preventDefault();
          set({ ...state, q: text });
        }}
      >
        <label htmlFor="search-words" className="sr-only">
          Search words
        </label>
        <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          id="search-words"
          type="search"
          autoFocus
          value={text}
          maxLength={SEARCH_MAX}
          onChange={(e) => setText(e.target.value)}
          placeholder="A name, a brand, a place, a dish…"
          className="h-12 w-full rounded-full border border-border bg-paper pl-12 pr-12 text-base shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        {text ? (
          <button
            type="button"
            aria-label="Clear the words"
            onClick={() => {
              setText("");
              set({ ...state, q: "" });
            }}
            className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted active:scale-95"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </form>

      <div className="mt-6 space-y-5">
        <Step n={1} title="What are you looking for?" hint="Pick one or more types — or none for everything.">
          <div className="flex flex-wrap gap-1.5">
            {FILTER_KIND_ORDER.map((k) => (
              <Chip key={k} on={state.types[k] !== undefined} onClick={() => set({ ...state, types: toggleKind(state.types, k) })}>
                <KindIcon kind={k} className="h-4 w-4" aria-hidden />
                <span className="sm:hidden">{kindChip(k)}</span>
                <span className="hidden sm:inline">{kindPlural(k)}</span>
              </Chip>
            ))}
          </div>
        </Step>

        {kinds.length ? (
          <Step n={2} title="Narrow it down" hint="Tags within the types you picked. Leave a type on “any” to see all of it.">
            <div className="space-y-4">
              {kinds.map((k) => (
                <TypeTags key={k} kind={k} chosen={state.types[k] ?? []} onToggle={(tag) => set({ ...state, types: toggleTag(state.types, k, tag) })} />
              ))}
            </div>
          </Step>
        ) : null}

        <Step n={kinds.length ? 3 : 2} title="Only show" hint="Handy when you want something you can see or click straight through to.">
          <div className="flex flex-wrap gap-1.5">
            <Chip on={state.img} onClick={() => set({ ...state, img: !state.img })}>
              <ImageIcon className="h-4 w-4" aria-hidden /> With a picture
            </Chip>
            <Chip on={state.link} onClick={() => set({ ...state, link: !state.link })}>
              <Link2 className="h-4 w-4" aria-hidden /> With a link
            </Chip>
            <Chip on={state.top} onClick={() => set({ ...state, top: !state.top })}>
              <Star className="h-4 w-4" aria-hidden /> Top picks only
            </Chip>
          </div>
        </Step>
      </div>

      <div className="mt-10 flex flex-wrap items-end justify-between gap-3 border-t border-foreground/25 pt-6">
        <h2 className="font-display text-2xl font-semibold tracking-tight" aria-live="polite">
          {empty ? "Newest first" : results.isLoading ? "Searching…" : picks.length ? "Results" : "No matches"}
          {kinds.length === 1 && !empty ? <span className="text-muted-foreground"> · {kindLabel(kinds[0])}</span> : null}
        </h2>
        {!empty ? (
          <Button variant="outline" className="rounded-full" onClick={() => { setText(""); set(readSearch("")); }}>
            Clear all
          </Button>
        ) : null}
      </div>

      <div className="mt-6">
        {results.isLoading ? (
          <PickListSkeleton count={3} />
        ) : results.isError ? (
          <EmptyState title="Search isn't working right now">Try again in a moment.</EmptyState>
        ) : picks.length === 0 ? (
          <EmptyState title="Nothing matches">Try fewer words, another type, or turn a filter off.</EmptyState>
        ) : (
          <>
            <div className={cn(PICK_GRID, results.isPlaceholderData && "opacity-60 transition-opacity")}>
              {picks.map((p) => (
                <PickCard key={p.id} pick={p} />
              ))}
            </div>
            <LoadMore hasMore={Boolean(results.hasNextPage)} loading={results.isFetchingNextPage} onMore={() => results.fetchNextPage()} />
          </>
        )}
      </div>
    </div>
  );
}
