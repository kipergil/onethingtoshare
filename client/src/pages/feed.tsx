import { Show, useAuth } from "@clerk/react";
import { listEvent, track } from "@/lib/analytics";
import {
  ArrowDownUp,
  ArrowRight,
  Search as SearchIcon,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { categoryLabel } from "@shared/categories";
import {
  FEED_SORTS,
  FEED_SORT_LABELS,
  FILTER_KIND_ORDER,
  isFeedSort,
  isPickKind,
} from "@shared/enums";
import {
  feedShowParam,
  isCustomFeed,
  parseFeedFilters,
  toggleKind,
  toggleTag,
} from "@shared/feed";
import { EmptyState } from "@/components/empty-state";
import { FeedSpotlight } from "@/components/feed-spotlight";
import { ProjectsCarousel } from "@/components/projects-carousel";
import { FLAG_OPTIONS, FilterSheet } from "@/components/filter-sheet";
import { LoadMore } from "@/components/load-more";
import { PreviewWall } from "@/components/preview-wall";
import { PageHeader } from "@/components/page-header";
import { PICK_GRID, PickCard } from "@/components/pick-card";
import { PickListSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { kindChip, kindPlural } from "@/lib/format";
import { useFeed, useMe } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { useNewPickHref } from "@/lib/new-pick-href";
import { resultTitle } from "@/lib/feed-subtitle";
import {
  FEED_SEARCH_MAX,
  FOCUS_SEARCH_EVENT,
  activeCount,
  href as feedHref,
  readFeedSearch,
  selectionEntries,
  singleKind,
  type FeedSearchState,
} from "@/lib/feed-search";
import NotFound from "./not-found";

/** The feed's `show` for a state: its types and tags, else the member's own feed choice (not while searching words). */
function showFor(
  s: FeedSearchState,
  saved: readonly string[],
): string | undefined {
  const entries = selectionEntries(s.sel);
  if (entries.length) return entries.join(",");
  return isCustomFeed(parseFeedFilters(saved)) && !s.q
    ? feedShowParam(saved)
    : undefined;
}

const flagsOf = (s: FeedSearchState) => ({
  top: s.top,
  img: s.img,
  link: s.link,
  q: s.q,
  sort: s.sort,
});

export default function FeedPage() {
  const params = useParams<{ kind?: string }>();
  const pathKind =
    params.kind && isPickKind(params.kind) ? params.kind : undefined;
  const [, navigate] = useLocation();
  // The types and tags come from the path (/kind/book?category=fiction) or ?types=; unknown ones are dropped.
  const state = readFeedSearch(useSearch(), pathKind);
  const to = (changes: Partial<FeedSearchState>) =>
    feedHref({ ...state, ...changes });
  const kind = singleKind(state.sel);
  const onlyTag =
    kind && state.sel[kind]!.length === 1 ? state.sel[kind]![0] : undefined;

  // The box is typed into freely; the URL (and the results) follow after a short pause.
  const [text, setText] = useState(state.q);
  useEffect(() => setText(state.q), [state.q]);
  useEffect(() => {
    if (text.trim() === state.q) return;
    const t = setTimeout(
      () => navigate(to({ q: text }), { replace: true }),
      300,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  // The magnifier in the top bar lands here: focus the box (also when arriving from another page).
  const input = useRef<HTMLInputElement>(null);
  // Marks where the search bar sits before it sticks, so the page can scroll it to the top.
  const searchAnchor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const focus = () => {
      const still = window.matchMedia?.(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      searchAnchor.current?.scrollIntoView?.({
        behavior: still ? "auto" : "smooth",
        block: "start",
      });
      input.current?.focus({ preventScroll: true });
    };
    if (
      (window.history.state as { focusSearch?: boolean } | null)?.focusSearch
    ) {
      // After the page has been put back at the top for the new address.
      requestAnimationFrame(focus);
      window.history.replaceState(
        { ...window.history.state, focusSearch: false },
        "",
      );
    }
    window.addEventListener(FOCUS_SEARCH_EVENT, focus);
    return () => window.removeEventListener(FOCUS_SEARCH_EVENT, focus);
  }, []);

  // A signed-in member's feed choice; until it's known, wait rather than flash everything.
  // Picking types, or searching words, looks through everything, whatever the member chose for their feed.
  const { isSignedIn } = useAuth();
  const me = useMe(isSignedIn === true);
  const saved = me.data?.member.feed_filters ?? [];
  const entries = selectionEntries(state.sel);
  const custom =
    isCustomFeed(parseFeedFilters(saved)) && !state.q && entries.length === 0;
  const waiting = isSignedIn === true && !me.data && !me.isError;
  const feed = useFeed(showFor(state, saved), !waiting, flagsOf(state));

  // The filter sheet edits a draft; the draft is counted as it changes, so "Show N picks" is live.
  // Its first count is the page's own query, already in the cache.
  const [draft, setDraft] = useState<FeedSearchState | null>(null);
  const counted = useFeed(
    draft ? showFor(draft, saved) : undefined,
    draft !== null && !waiting,
    draft ? flagsOf(draft) : {},
  );

  // Analytics: each search or filter is counted once, when its results have arrived.
  const counted0 = feed.data?.pages[0]?.total;
  const reported = useRef("");
  const settled = text.trim() === state.q && !feed.isFetching;
  useEffect(() => {
    if (!settled || counted0 === undefined) return;
    const ev = listEvent(
      "feed",
      {
        q: state.q,
        filters: entries,
        img: state.img,
        link: state.link,
        sort: state.sort,
      },
      counted0,
    );
    if (!ev || ev.key === reported.current) return;
    reported.current = ev.key;
    track(ev.name, ev.params);
  });
  const newPickHref = useNewPickHref();
  if (params.kind && !pathKind) return <NotFound />;
  const picks = feed.data?.pages.flatMap((p) => p.picks) ?? [];
  const total = feed.data?.pages[0]?.total;
  const active = activeCount(state);
  const searching = Boolean(state.q) || active > 0;
  // Typed but not yet sent, or sent and still coming back.
  const pending =
    text.trim() !== state.q || (feed.isFetching && !feed.isFetchingNextPage);

  // What's applied, each removable on its own.
  const pills: Array<readonly [string, string, string]> = [];
  for (const k of FILTER_KIND_ORDER) {
    const tags = state.sel[k];
    if (!tags) continue;
    if (!tags.length)
      pills.push([k, kindPlural(k), to({ sel: toggleKind(state.sel, k) })]);
    for (const t of tags)
      pills.push([
        `${k}:${t}`,
        `${categoryLabel(k, t)} · ${kindChip(k)}`,
        to({ sel: toggleTag(state.sel, k, t) }),
      ]);
  }
  for (const [f, , label] of FLAG_OPTIONS)
    if (state[f]) pills.push([f, label, to({ [f]: false })]);

  return (
    <div className="container py-10 sm:py-14">
      <PageHeader
        eyebrow={
          <>
            {kind ? kindPlural(kind) : "The feed"}
            {kind && onlyTag ? ` · ${categoryLabel(kind, onlyTag)}` : ""}
          </>
        }
        title="Share what you'd recommend."
        actions={
          <>
            <Show when="signed-out">
              <Button
                asChild
                size="lg"
                className="h-11 rounded-full px-4 text-sm sm:h-12 sm:px-6 sm:text-base"
              >
                <Link href="/sign-up">
                  Share a pick <ArrowRight />
                </Link>
              </Button>
            </Show>
            <Show when="signed-in">
              <Button
                asChild
                size="lg"
                className="h-11 rounded-full px-4 text-sm sm:h-12 sm:px-6 sm:text-base"
              >
                <Link href={newPickHref}>
                  Share a pick <ArrowRight />
                </Link>
              </Button>
            </Show>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="h-11 rounded-full px-4 text-sm sm:h-12 sm:px-6 sm:text-base"
            >
              <Link href="/how-it-works">How it works</Link>
            </Button>
          </>
        }
      />

      {/* Only on the plain feed, above the search: once someone searches or filters, the results are what they want. */}
      {searching ? null : <ProjectsCarousel />}
      {searching ? null : <FeedSpotlight />}

      {/* The search bar stays under the top bar while the page scrolls. */}
      <div ref={searchAnchor} aria-hidden className="scroll-mt-16" />
      <div
        className={cn(
          "sticky top-16 z-raised -mx-5 border-b border-transparent bg-background/90 px-5 py-2.5 backdrop-blur supports-[backdrop-filter]:bg-background/75",
          searching ? "mt-8" : "mt-4",
        )}
      >
        <form
          role="search"
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim() !== state.q)
              navigate(to({ q: text }), { replace: true });
            input.current?.blur(); // done typing: put the keyboard away
          }}
        >
          <div className="relative min-w-0 flex-1">
            <label htmlFor="feed-search" className="sr-only">
              Search
            </label>
            <SearchIcon
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <input
              ref={input}
              id="feed-search"
              type="search"
              enterKeyHint="search"
              value={text}
              maxLength={FEED_SEARCH_MAX}
              onChange={(e) => setText(e.target.value)}
              placeholder="Search a name, brand, place, dish…"
              className="h-11 w-full rounded-full border border-border bg-paper pl-11 pr-11 text-base shadow-sm [&::-webkit-search-cancel-button]:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {text ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setText("");
                  navigate(to({ q: "" }), { replace: true });
                  input.current?.focus();
                }}
                className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground active:scale-95"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            ) : null}
          </div>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={draft !== null}
            onClick={() => setDraft(state)}
            className={cn(
              "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold active:scale-[0.97]",
              active
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-paper text-foreground/80 hover:border-foreground/40",
            )}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden />
            Filters
            {active ? (
              <span className="tabular-nums" aria-label={`${active} on`}>
                · {active}
              </span>
            ) : null}
          </button>
        </form>
      </div>

      <FilterSheet
        open={draft !== null}
        onOpenChange={(o) => setDraft(o ? state : null)}
        draft={draft ?? state}
        onDraft={setDraft}
        total={counted.data?.pages[0]?.total}
        counting={counted.isFetching}
        signedIn={isSignedIn === true}
        onApply={() => {
          if (draft)
            navigate(feedHref({ ...draft, q: state.q }), { replace: true });
          setDraft(null);
        }}
      />

      <div className="mt-4 flex min-h-8 flex-wrap items-center gap-x-3 gap-y-2">
        <p role="status" className="type-count min-w-0 flex-1">
          {pending || total === undefined
            ? "Searching…"
            : resultTitle({
                total,
                sel: state.sel,
                img: state.img,
                link: state.link,
                q: state.q,
              })}
        </p>
        {/* A round icon button on phones (the system picker opens on tap), the full menu from sm up. */}
        <label
          className="relative ml-auto inline-flex shrink-0 items-center"
          title={`Sort: ${FEED_SORT_LABELS[state.sort]}`}
        >
          <span className="sr-only">Sort by</span>
          <ArrowDownUp
            aria-hidden
            className={cn(
              "pointer-events-none absolute left-1/2 h-4 w-4 -translate-x-1/2 sm:left-3 sm:h-3.5 sm:w-3.5 sm:translate-x-0",
              state.sort === "best" ? "text-muted-foreground" : "text-accent",
            )}
          />
          <select
            value={state.sort}
            onChange={(e) => {
              if (!isFeedSort(e.target.value)) return;
              track("sort", { where: "feed", sort: e.target.value });
              navigate(to({ sort: e.target.value }), { replace: true });
            }}
            className={cn(
              "h-10 w-10 cursor-pointer appearance-none rounded-full border bg-paper text-sm font-medium text-transparent transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95 [&>option]:text-foreground",
              "sm:h-9 sm:w-auto sm:py-1 sm:pl-8 sm:pr-8 sm:text-foreground",
              state.sort === "best" ? "border-border" : "border-accent/50",
            )}
          >
            {FEED_SORTS.map((s) => (
              <option key={s} value={s}>
                {FEED_SORT_LABELS[s]}
              </option>
            ))}
          </select>
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            className="pointer-events-none absolute right-3 hidden h-3.5 w-3.5 fill-none stroke-current stroke-2 text-muted-foreground sm:block"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </label>
        {custom && isSignedIn ? (
          <Link
            href="/feed-settings"
            className="text-sm font-semibold text-accent underline-offset-4 hover:underline"
          >
            Your feed · Customize
          </Link>
        ) : null}
      </div>
      {pills.length || searching ? (
        <ul
          className="mt-2 flex flex-wrap items-center gap-1.5"
          aria-label="Applied filters"
        >
          {pills.map(([key, label, href]) => (
            <li key={key}>
              <Link
                href={href}
                replace
                aria-label={`Remove ${label}`}
                className="inline-flex min-h-8 items-center gap-1 rounded-full bg-accent/10 pl-3 pr-2 text-[0.8rem] font-semibold text-accent hover:bg-accent/15 active:scale-[0.97]"
              >
                {label}
                <X className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </li>
          ))}
          <li>
            <Link
              href="/"
              onClick={() => setText("")}
              className="inline-flex min-h-8 items-center px-1.5 text-sm font-semibold text-accent underline-offset-4 hover:underline"
            >
              Clear all
            </Link>
          </li>
        </ul>
      ) : null}

      <section className="mt-6" aria-busy={feed.isPending}>
        {feed.isPending ? (
          <PickListSkeleton count={6} />
        ) : feed.isError ? (
          <EmptyState title="The feed didn't load">
            Try again in a moment.
          </EmptyState>
        ) : picks.length === 0 ? (
          state.q ? (
            <EmptyState title={`Nothing matches “${state.q}”`}>
              Try fewer words, another type, or turn a filter off.{" "}
              <Link
                href={to({ q: "" })}
                onClick={() => setText("")}
                className="font-semibold text-accent underline-offset-4 hover:underline"
              >
                Clear search
              </Link>
            </EmptyState>
          ) : state.top || state.img || state.link ? (
            <EmptyState title="Nothing matches these filters">
              <Link
                href={to({ top: false, img: false, link: false })}
                className="font-semibold text-accent underline-offset-4 hover:underline"
              >
                Show everything
              </Link>
            </EmptyState>
          ) : kind && onlyTag ? (
            <EmptyState
              title={`Nothing in ${categoryLabel(kind, onlyTag)} yet`}
            >
              <Link
                href={`/kind/${kind}`}
                className="font-semibold text-accent underline-offset-4 hover:underline"
              >
                See all {kindPlural(kind).toLowerCase()}
              </Link>
            </EmptyState>
          ) : entries.length ? (
            <EmptyState title="Nothing in these types and tags yet">
              <Link
                href="/"
                className="font-semibold text-accent underline-offset-4 hover:underline"
              >
                Show everything
              </Link>
            </EmptyState>
          ) : custom ? (
            <EmptyState title="Nothing in your feed yet">
              Nothing matches the types you chose.{" "}
              <Link
                href="/feed-settings"
                className="font-semibold text-accent underline-offset-4 hover:underline"
              >
                Customize your feed
              </Link>
            </EmptyState>
          ) : (
            <EmptyState title="Nothing shared here yet">
              Be the first.{" "}
              <Link
                href={newPickHref}
                className="font-semibold text-accent underline-offset-4 hover:underline"
              >
                Share one
              </Link>
            </EmptyState>
          )
        ) : (
          <>
            <div
              className={cn(
                PICK_GRID,
                feed.isPlaceholderData && "opacity-60 transition-opacity",
              )}
            >
              {picks.map((p, i) => (
                <PickCard key={p.id} pick={p} index={i + 1} />
              ))}
            </div>
            <LoadMore
              hasMore={Boolean(feed.hasNextPage)}
              loading={feed.isFetchingNextPage}
              onMore={() => feed.fetchNextPage()}
            />
            {feed.data?.pages[0]?.preview ? (
              <PreviewWall total={total} shown={picks.length} />
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
