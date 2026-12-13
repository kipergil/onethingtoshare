import { Show, useAuth } from "@clerk/react";
import { ArrowRight, Image as ImageIcon, Link2, Search as SearchIcon, SlidersHorizontal, Star, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { categoryLabel, isCategoryOf } from "@shared/categories";
import { FILTER_KIND_ORDER, isPickKind } from "@shared/enums";
import { feedShowParam, isCustomFeed, parseFeedFilters, shownKinds } from "@shared/feed";
import { CategoryFilter } from "@/components/category-tags";
import { EmptyState } from "@/components/empty-state";
import { KindTabs } from "@/components/kind-tabs";
import { LoadMore } from "@/components/load-more";
import { PICK_GRID, PickCard } from "@/components/pick-card";
import { PickListSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { kindPlural } from "@/lib/format";
import { useFeed, useMe } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { useNewPickHref } from "@/lib/new-pick-href";
import { feedSubtitle } from "@/lib/feed-subtitle";
import {
  FEED_SEARCH_MAX,
  FOCUS_SEARCH_EVENT,
  advancedCount,
  href as feedHref,
  keepAcrossTypes,
  readFeedSearch,
  resultLine,
  type FeedFlag,
} from "@/lib/feed-search";
import NotFound from "./not-found";

const FLAG_CHIPS: ReadonlyArray<readonly [FeedFlag, typeof ImageIcon, string]> = [
  ["img", ImageIcon, "With a picture"],
  ["link", Link2, "With a link"],
  ["top", Star, "Top picks only"],
];

export default function FeedPage() {
  const params = useParams<{ kind?: string }>();
  const kind = params.kind && isPickKind(params.kind) ? params.kind : undefined;
  const [path, navigate] = useLocation();
  const state = readFeedSearch(useSearch());
  // An unknown ?category= is ignored rather than sent: the feed of the whole kind shows instead.
  const category = kind && state.category && isCategoryOf(kind, state.category) ? state.category : undefined;
  const current = { ...state, category };
  const to = (changes: Partial<typeof current>) => feedHref(path, { ...current, ...changes });

  // The box is typed into freely; the URL (and the results) follow after a short pause.
  const [text, setText] = useState(state.q);
  useEffect(() => setText(state.q), [state.q]);
  useEffect(() => {
    if (text.trim() === state.q) return;
    const t = setTimeout(() => navigate(to({ q: text }), { replace: true }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  // The magnifier in the top bar lands here: focus the box (also when arriving from another page).
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const focus = () => input.current?.focus({ preventScroll: false });
    if ((window.history.state as { focusSearch?: boolean } | null)?.focusSearch) {
      focus();
      window.history.replaceState({ ...window.history.state, focusSearch: false }, "");
    }
    window.addEventListener(FOCUS_SEARCH_EVENT, focus);
    return () => window.removeEventListener(FOCUS_SEARCH_EVENT, focus);
  }, []);

  // The tag and the flags sit behind a toggle; it starts open when one of them is already on.
  const active = advancedCount(current);
  const [open, setOpen] = useState(active > 0);

  // A signed-in member's feed choice; until it's known, wait rather than flash everything.
  // Searching words looks through everything, whatever the member chose for their feed.
  const { isSignedIn } = useAuth();
  const me = useMe(isSignedIn === true);
  const saved = me.data?.member.feed_filters ?? [];
  const selection = parseFeedFilters(saved);
  const custom = isCustomFeed(selection) && !state.q;
  const waiting = isSignedIn === true && !me.data && !me.isError;
  const feed = useFeed(kind, category, custom ? feedShowParam(saved) : undefined, !waiting, {
    top: state.top,
    img: state.img,
    link: state.link,
    q: state.q,
  });
  const newPickHref = useNewPickHref();
  if (params.kind && !kind) return <NotFound />;
  const picks = feed.data?.pages.flatMap((p) => p.picks) ?? [];
  const total = feed.data?.pages[0]?.total;
  const searching = Boolean(state.q) || active > 0 || Boolean(kind);
  // Typed but not yet sent, or sent and still coming back.
  const pending = text.trim() !== state.q || (feed.isFetching && !feed.isFetchingNextPage);

  return (
    <div className="container py-10 sm:py-14">
      <section className="max-w-3xl">
        <p className="label-caps text-muted-foreground">
          {kind ? kindPlural(kind) : "The feed"}
          {kind && category ? ` · ${categoryLabel(kind, category)}` : ""}
        </p>
        <h1 className="mt-3 font-display text-5xl font-semibold leading-[0.95] tracking-tight sm:text-7xl">
          {kind ? "The ones people swear by." : "Share what you'd recommend."}
        </h1>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Show when="signed-out">
            <Button asChild size="lg" className="h-11 rounded-full px-4 text-sm sm:h-12 sm:px-6 sm:text-base">
              <Link href="/sign-up">
                Share your one thing <ArrowRight />
              </Link>
            </Button>
          </Show>
          <Show when="signed-in">
            <Button asChild size="lg" className="h-11 rounded-full px-4 text-sm sm:h-12 sm:px-6 sm:text-base">
              <Link href={newPickHref}>
                Share your one thing <ArrowRight />
              </Link>
            </Button>
          </Show>
          <Button asChild variant="outline" size="lg" className="h-11 rounded-full px-4 text-sm sm:h-12 sm:px-6 sm:text-base">
            <Link href="/how-it-works">How it works</Link>
          </Button>
        </div>
      </section>

      {/* The search bar stays under the top bar while the page scrolls. */}
      <div className="sticky top-16 z-raised -mx-5 mt-8 border-b border-transparent bg-background/90 px-5 py-2.5 backdrop-blur supports-[backdrop-filter]:bg-background/75">
        <form
          role="search"
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim() !== state.q) navigate(to({ q: text }), { replace: true });
            input.current?.blur(); // done typing: put the keyboard away
          }}
        >
          <div className="relative min-w-0 flex-1">
            <label htmlFor="feed-search" className="sr-only">
              Search
            </label>
            <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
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
            aria-expanded={open}
            aria-controls="feed-filters"
            onClick={() => setOpen((o) => !o)}
            className={cn(
              "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold active:scale-[0.97]",
              open || active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-paper text-foreground/80 hover:border-foreground/40",
            )}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">Filters</span>
            <span className="sr-only sm:hidden">Filters</span>
            {active ? (
              <span className="tabular-nums" aria-label={`${active} on`}>
                · {active}
              </span>
            ) : null}
          </button>
        </form>
      </div>

      <div className="mt-3">
        <KindTabs
          active={kind}
          kinds={custom ? shownKinds(selection) : FILTER_KIND_ORDER}
          allLabel={custom ? "Your feed" : "Everything"}
          keep={keepAcrossTypes(current)}
          trailing={
            isSignedIn ? (
              <Link
                href="/feed-settings"
                className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-full border border-dashed border-border px-2 text-xs font-medium sm:min-h-8 sm:px-2.5 sm:text-[0.8rem] text-foreground/70 hover:border-foreground/40 hover:text-foreground active:scale-[0.97]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
                Customize
              </Link>
            ) : null
          }
        />
        {open ? (
          <div id="feed-filters" className="mt-3 space-y-3 rounded-lg border border-border bg-paper/60 p-3 sm:p-4">
            <div>
              <p className="label-caps mb-1.5 text-muted-foreground">Tags</p>
              {kind ? (
                <CategoryFilter kind={kind} active={category} keep={keepAcrossTypes(current)} />
              ) : (
                <p className="text-sm text-muted-foreground">Pick a type above to narrow it down by its tags.</p>
              )}
            </div>
            <div>
              <p className="label-caps mb-1.5 text-muted-foreground">Only show</p>
              <div className="flex flex-wrap gap-1.5">
                {FLAG_CHIPS.map(([name, Icon, label]) => (
                  <Link
                    key={name}
                    href={to({ [name]: !current[name] })}
                    replace
                    aria-pressed={current[name]}
                    className={cn(
                      "inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-[0.8rem] font-semibold active:scale-[0.97]",
                      current[name] ? "border-primary bg-primary text-primary-foreground" : "border-border bg-paper text-foreground/80 hover:border-foreground/40",
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden />
                    {label}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        ) : null}
        <p className="mt-5 max-w-2xl text-lg text-foreground/80">
          {feedSubtitle({ kind, category, img: state.img, link: state.link, custom: custom && !kind })}
        </p>
        {searching ? (
          <div className="mt-2 flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1">
            <p role="status" className="text-sm font-semibold tabular-nums text-foreground/80">
              {pending || total === undefined ? "Searching…" : resultLine(total, state.q)}
            </p>
            <Link
              href={path === "/" || !kind ? "/" : `/kind/${kind}`}
              onClick={() => setText("")}
              className="text-sm font-semibold text-accent underline-offset-4 hover:underline"
            >
              {kind ? "Clear search and filters" : "Clear all"}
            </Link>
          </div>
        ) : null}
      </div>

      <section className="mt-6" aria-busy={feed.isPending}>
        {feed.isPending ? (
          <PickListSkeleton count={6} />
        ) : feed.isError ? (
          <EmptyState title="The feed didn't load">Try again in a moment.</EmptyState>
        ) : picks.length === 0 ? (
          state.q ? (
            <EmptyState title={`Nothing matches “${state.q}”`}>
              Try fewer words, another type, or turn a filter off.{" "}
              <Link href={to({ q: "" })} onClick={() => setText("")} className="font-semibold text-accent underline-offset-4 hover:underline">
                Clear search
              </Link>
            </EmptyState>
          ) : state.top || state.img || state.link ? (
            <EmptyState title="Nothing matches these filters">
              <Link href={to({ top: false, img: false, link: false })} className="font-semibold text-accent underline-offset-4 hover:underline">
                Show everything
              </Link>
            </EmptyState>
          ) : category && kind ? (
            <EmptyState title={`Nothing in ${categoryLabel(kind, category)} yet`}>
              <Link href={`/kind/${kind}`} className="font-semibold text-accent underline-offset-4 hover:underline">
                See all {kindPlural(kind).toLowerCase()}
              </Link>
            </EmptyState>
          ) : custom && !kind ? (
            <EmptyState title="Nothing in your feed yet">
              Nothing matches the types you chose.{" "}
              <Link href="/feed-settings" className="font-semibold text-accent underline-offset-4 hover:underline">
                Customize your feed
              </Link>
            </EmptyState>
          ) : (
            <EmptyState title="Nothing shared here yet">
              Be the first.{" "}
              <Link href={newPickHref} className="font-semibold text-accent underline-offset-4 hover:underline">
                Share one
              </Link>
            </EmptyState>
          )
        ) : (
          <>
            <div className={cn(PICK_GRID, feed.isPlaceholderData && "opacity-60 transition-opacity")}>
              {picks.map((p, i) => (
                <PickCard key={p.id} pick={p} index={i + 1} />
              ))}
            </div>
            <LoadMore hasMore={Boolean(feed.hasNextPage)} loading={feed.isFetchingNextPage} onMore={() => feed.fetchNextPage()} />
          </>
        )}
      </section>
    </div>
  );
}
