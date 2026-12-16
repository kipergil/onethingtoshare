import { useEffect } from "react";
import { useAuth } from "@clerk/react";
import { listEvent, track } from "@/lib/analytics";
import { ArrowDownUp, Lock, Search as SearchIcon, X } from "lucide-react";
import { Link, useLocation, useSearch } from "wouter";
import { COLLECTION_SORTS, COLLECTION_SORT_LABELS, findCollections, isCollectionSort, type CollectionSort } from "@shared/collection-list";
import { CollectionCard, CollectionCardSkeleton } from "@/components/collection-card";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PageNav } from "@/components/page-nav";
import { Button } from "@/components/ui/button";
import { useCollections } from "@/lib/queries";
import { useSignInHref } from "@/lib/sign-in";

const GRID = "grid gap-5 sm:grid-cols-2 lg:grid-cols-3";

/**
 * /collections — Seçkiler: ready-made lists editors build from what members share.
 * Everyone sees what each holds; opening one needs an account.
 */
export default function CollectionsPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const locked = isLoaded && !isSignedIn;
  const collections = useCollections();
  const all = collections.data?.collections ?? [];
  const [location, navigate] = useLocation();
  const params = new URLSearchParams(useSearch());
  const q = params.get("q") ?? "";
  const rawSort = params.get("sort");
  const sort: CollectionSort = isCollectionSort(rawSort) ? rawSort : "editors";
  const browsing = !q.trim() && sort === "editors";
  const found = findCollections(all, q, sort);
  // Featured first only while browsing; a search or another order shows one list.
  const featured = browsing ? all.filter((c) => c.featured).slice(0, 3) : [];
  const rest = browsing ? all.filter((c) => !featured.includes(c)) : found;
  const signInLink = useSignInHref();
  // Analytics: a search over the collections, once typing has paused.
  useEffect(() => {
    if (!collections.data) return;
    const t = window.setTimeout(() => {
      const ev = listEvent("collections", { q, filters: [], sort }, found.length);
      if (ev) track(ev.name, ev.params);
    }, 1200);
    return () => window.clearTimeout(t);
  }, [q, sort, !!collections.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const setParams = (next: { q?: string; sort?: CollectionSort }) => {
    const p = new URLSearchParams();
    const nq = (next.q ?? q).slice(0, 80);
    const ns = next.sort ?? sort;
    if (nq) p.set("q", nq);
    if (ns !== "editors") p.set("sort", ns);
    const query = p.toString();
    navigate(query ? `${location}?${query}` : location, { replace: true });
  };

  return (
    <div className="container py-10 sm:py-14">
      <PageNav />
      <PageHeader
        eyebrow={
          <>
            Collections · <span lang="tr">Seçkiler</span>
          </>
        }
        title="Ready-made lists, picked from what members share"
        description="Breakfast tables, bakeries, the brands from home: each collection gathers the picks on one theme, best first. Open one and browse."
      >
        {locked ? (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
              <Lock className="h-3.5 w-3.5" aria-hidden /> Open to members: it's free.
            </span>
            <Button asChild size="sm" className="rounded-full">
              <Link href={signInLink}>Sign in to open them</Link>
            </Button>
          </div>
        ) : null}
      </PageHeader>

      <div className="mt-10">
        {collections.isLoading ? (
          <div role="status" aria-label="Loading collections" className="space-y-5">
            <div className={GRID}>
              {Array.from({ length: 3 }, (_, i) => (
                <CollectionCardSkeleton key={i} large />
              ))}
            </div>
            <div className={GRID}>
              {Array.from({ length: 6 }, (_, i) => (
                <CollectionCardSkeleton key={i} />
              ))}
            </div>
          </div>
        ) : collections.isError ? (
          <p className="text-center text-muted-foreground">The collections didn't load. Try again in a moment.</p>
        ) : all.length === 0 ? (
          <EmptyState title="No collections yet">
            <p>Editors are putting the first ones together. Meanwhile, the feed has everything.</p>
            <Button asChild className="mt-5 rounded-full">
              <Link href="/">Browse the feed</Link>
            </Button>
          </EmptyState>
        ) : (
          <>
            <div className="mb-8 flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <label htmlFor="collections-search" className="sr-only">
                  Search collections
                </label>
                <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input
                  id="collections-search"
                  type="search"
                  enterKeyHint="search"
                  value={q}
                  maxLength={80}
                  onChange={(e) => setParams({ q: e.target.value })}
                  placeholder="Search collections…"
                  className="h-11 w-full rounded-full border border-border bg-paper pl-11 pr-11 text-base shadow-sm [&::-webkit-search-cancel-button]:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                {q ? (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setParams({ q: "" })}
                    className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                ) : null}
              </div>
              <label className="relative inline-flex shrink-0 items-center" title={`Sort: ${COLLECTION_SORT_LABELS[sort]}`}>
                <span className="sr-only">Sort by</span>
                <ArrowDownUp aria-hidden className="pointer-events-none absolute left-1/2 h-4 w-4 -translate-x-1/2 text-muted-foreground sm:left-3 sm:h-3.5 sm:w-3.5 sm:translate-x-0" />
                <select
                  value={sort}
                  onChange={(e) => isCollectionSort(e.target.value) && setParams({ sort: e.target.value })}
                  className="h-11 w-11 cursor-pointer appearance-none rounded-full border border-border bg-paper text-sm font-medium text-transparent hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95 sm:w-auto sm:pl-8 sm:pr-8 sm:text-foreground [&>option]:text-foreground"
                >
                  {COLLECTION_SORTS.map((s) => (
                    <option key={s} value={s}>
                      {COLLECTION_SORT_LABELS[s]}
                    </option>
                  ))}
                </select>
                <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute right-3 hidden h-3.5 w-3.5 fill-none stroke-current stroke-2 text-muted-foreground sm:block">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </label>
            </div>

            {!browsing ? (
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 text-sm text-muted-foreground" aria-live="polite">
                <p>
                  Results (<span className="tabular-nums">{found.length}</span>) {found.length === 1 ? "collection" : "collections"} found
                  {q.trim() ? <> for “{q.trim()}”</> : null}
                </p>
                <button
                  type="button"
                  onClick={() => navigate(location, { replace: true })}
                  className="rounded-sm font-medium text-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Clear all
                </button>
              </div>
            ) : null}

            {!browsing && found.length === 0 ? (
              <EmptyState title="No collection matches">
                <p>Try another word, or search the feed: it has every pick.</p>
                <Button asChild className="mt-5 rounded-full">
                  <Link href={`/?q=${encodeURIComponent(q.trim())}`}>Search the feed</Link>
                </Button>
              </EmptyState>
            ) : null}

            {featured.length ? (
              <section aria-labelledby="featured-collections">
                <h2 id="featured-collections" className="label-caps mb-4 text-muted-foreground">
                  Featured
                </h2>
                <div className={GRID}>
                  {featured.map((c) => (
                    <CollectionCard key={c.slug} collection={c} locked={locked} large />
                  ))}
                </div>
              </section>
            ) : null}
            {rest.length ? (
              <section aria-labelledby="all-collections" className={featured.length ? "mt-12" : undefined}>
                {browsing ? (
                  <h2 id="all-collections" className="label-caps mb-4 text-muted-foreground">
                    {featured.length ? "More collections" : "All collections"} <span className="tabular-nums">({rest.length})</span>
                  </h2>
                ) : (
                  <h2 id="all-collections" className="sr-only">
                    Matching collections
                  </h2>
                )}
                <div className={`${GRID} xl:grid-cols-4`}>
                  {rest.map((c) => (
                    <CollectionCard key={c.slug} collection={c} locked={locked} />
                  ))}
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
