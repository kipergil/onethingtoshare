import { ArrowDownUp, Search as SearchIcon, X } from "lucide-react";
import { useEffect, useState } from "react";
import { categoryLabel, PICK_CATEGORIES } from "@shared/categories";
import { FEED_SORTS, FEED_SORT_LABELS, isFeedSort, isPickKind, PICK_KIND_LABELS, type FeedSort, type PickKind } from "@shared/enums";
import { parseFeedFilters } from "@shared/feed";
import type { CollectionSearch } from "@shared/types";
import { cn } from "@/lib/utils";

/** What a member is looking for inside a collection, as kept in the page's address. */
export interface CollectionRefine {
  q: string;
  /** One type, and optionally one of its tags. */
  kind?: PickKind;
  tag?: string;
  sort?: FeedSort;
}

export function readRefine(search: string): CollectionRefine {
  const p = new URLSearchParams(search);
  const kind = p.get("kind");
  const sort = p.get("sort");
  return {
    q: (p.get("q") ?? "").trim().slice(0, 80),
    kind: isPickKind(kind) ? kind : undefined,
    tag: isPickKind(kind) ? p.get("tag") || undefined : undefined,
    sort: isFeedSort(sort) ? sort : undefined,
  };
}

export function refineQuery(r: CollectionRefine): string {
  const p = new URLSearchParams();
  if (r.q) p.set("q", r.q);
  if (r.kind) p.set("kind", r.kind);
  if (r.kind && r.tag) p.set("tag", r.tag);
  if (r.sort) p.set("sort", r.sort);
  return p.toString();
}

/** The API's form: the type or tag as a `types` entry. */
export function refineParams(r: CollectionRefine): string {
  const p = new URLSearchParams();
  if (r.q) p.set("q", r.q);
  if (r.kind) p.set("types", r.tag ? `${r.kind}:${r.tag}` : r.kind);
  if (r.sort) p.set("sort", r.sort);
  return p.toString();
}

/** The tags a member can narrow a type to: the collection's own tags for it, else all of that type's. */
export function tagsFor(search: CollectionSearch, kind: PickKind): string[] {
  const sel = parseFeedFilters((search.show ?? "").split(",").filter(Boolean));
  const own = sel[kind];
  return own && own.length ? own : PICK_CATEGORIES[kind].map(([v]) => v);
}

const SHOWN_TAGS = 8;

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97]",
        on ? "border-foreground bg-foreground text-background" : "border-border bg-paper hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

/**
 * Search, types and tags, and order inside a collection. Words add to the collection's own;
 * types and tags only narrow it.
 */
export function CollectionToolbar({
  value,
  onChange,
  search,
  kinds,
}: {
  value: CollectionRefine;
  onChange: (next: CollectionRefine) => void;
  search: CollectionSearch;
  /** The collection's types with picks, most first. */
  kinds: Array<{ kind: PickKind; count: number }>;
}) {
  const [text, setText] = useState(value.q);
  const [allTags, setAllTags] = useState(false);
  useEffect(() => setText(value.q), [value.q]);
  // Typing settles for a moment before the list follows.
  useEffect(() => {
    if (text.trim() === value.q) return;
    const t = setTimeout(() => onChange({ ...value, q: text.trim() }), 350);
    return () => clearTimeout(t);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  const sort = value.sort ?? search.sort ?? "best";
  const kind = value.kind ?? (kinds.length === 1 ? kinds[0].kind : undefined);
  const tags = kind ? tagsFor(search, kind) : [];
  const shownTags = allTags || tags.length <= SHOWN_TAGS + 1 ? tags : [...tags.slice(0, SHOWN_TAGS), ...(value.tag && !tags.slice(0, SHOWN_TAGS).includes(value.tag) ? [value.tag] : [])];

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <label htmlFor="collection-search" className="sr-only">
            Search in this collection
          </label>
          <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            id="collection-search"
            type="search"
            enterKeyHint="search"
            value={text}
            maxLength={80}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onChange({ ...value, q: text.trim() });
            }}
            placeholder="Search in this collection…"
            className="h-11 w-full rounded-full border border-border bg-paper pl-11 pr-11 text-base shadow-sm [&::-webkit-search-cancel-button]:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {text ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setText("");
                onChange({ ...value, q: "" });
              }}
              className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground active:scale-95"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
        </div>
        <label className="relative inline-flex shrink-0 items-center" title={`Sort: ${FEED_SORT_LABELS[sort]}`}>
          <span className="sr-only">Sort by</span>
          <ArrowDownUp aria-hidden className="pointer-events-none absolute left-1/2 h-4 w-4 -translate-x-1/2 text-muted-foreground sm:left-3 sm:h-3.5 sm:w-3.5 sm:translate-x-0" />
          <select
            value={sort}
            onChange={(e) => isFeedSort(e.target.value) && onChange({ ...value, sort: e.target.value === (search.sort ?? "best") ? undefined : e.target.value })}
            className="h-11 w-11 cursor-pointer appearance-none rounded-full border border-border bg-paper text-sm font-medium text-transparent hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95 sm:w-auto sm:pl-8 sm:pr-8 sm:text-foreground [&>option]:text-foreground"
          >
            {FEED_SORTS.map((s) => (
              <option key={s} value={s}>
                {FEED_SORT_LABELS[s]}
              </option>
            ))}
          </select>
          <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute right-3 hidden h-3.5 w-3.5 fill-none stroke-current stroke-2 text-muted-foreground sm:block">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </label>
      </div>

      {kinds.length > 1 ? (
        <div role="group" aria-label="Types" className="flex flex-wrap gap-2">
          <Chip on={!value.kind} onClick={() => onChange({ ...value, kind: undefined, tag: undefined })}>
            All
          </Chip>
          {kinds.map((k) => (
            <Chip key={k.kind} on={value.kind === k.kind} onClick={() => onChange({ ...value, kind: value.kind === k.kind ? undefined : k.kind, tag: undefined })}>
              {PICK_KIND_LABELS[k.kind].plural}
              <span className="tabular-nums opacity-60">{k.count}</span>
            </Chip>
          ))}
        </div>
      ) : null}

      {kind && tags.length > 1 ? (
        <div role="group" aria-label="Tags" className="flex flex-wrap gap-2">
          <Chip on={!value.tag} onClick={() => onChange({ ...value, kind: value.kind, tag: undefined })}>
            All {PICK_KIND_LABELS[kind].plural.toLowerCase()}
          </Chip>
          {shownTags.map((t) => (
            <Chip key={t} on={value.tag === t} onClick={() => onChange({ ...value, kind, tag: value.tag === t ? undefined : t })}>
              {categoryLabel(kind, t)}
            </Chip>
          ))}
          {tags.length > shownTags.length || allTags ? (
            <button
              type="button"
              onClick={() => setAllTags((v) => !v)}
              className="inline-flex h-8 items-center rounded-full border border-dashed border-border px-3 text-sm font-medium hover:bg-muted active:scale-[0.97]"
            >
              {allTags ? "Fewer" : `+${tags.length - shownTags.length} more`}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
