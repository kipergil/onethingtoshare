import { useEffect, useRef } from "react";
import { usePageMeta } from "@/lib/use-page-meta";
import { useAuth } from "@clerk/react";
import { listEvent, track } from "@/lib/analytics";
import { ArrowRight, Lock } from "lucide-react";
import { Link, useLocation, useSearch } from "wouter";
import { signInHref } from "@/lib/sign-in";
import { PICK_KIND_LABELS } from "@shared/enums";
import type {
  CollectionCover as CoverPicture,
  CollectionSummary,
  Pick,
} from "@shared/types";
import { imageSrc } from "@shared/images";
import {
  CollectionCard,
  CollectionCover,
  collectionFeedHref,
  picksLabel,
} from "@/components/collection-card";
import {
  CollectionToolbar,
  readRefine,
  refineParams,
  refineQuery,
} from "@/components/collection-toolbar";
import { EmptyState } from "@/components/empty-state";
import { KindIcon } from "@/components/kind-icon";
import { LoadMore } from "@/components/load-more";
import { PageNav } from "@/components/page-nav";
import { PICK_GRID, PickCard } from "@/components/pick-card";
import { KIND_BG } from "@/components/pick-cover";
import { PickListSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import {
  useCollection,
  useCollectionPicks,
  useCollections,
} from "@/lib/queries";
import { cn } from "@/lib/utils";

/**
 * /collections/:slug — one collection. Everyone sees what it is and how many picks it holds;
 * members see the picks themselves, exactly as the feed lists them.
 */
export default function CollectionPage({
  params,
}: {
  params: { slug: string };
}) {
  const slug = params.slug;
  const [location, navigate] = useLocation();
  const search = useSearch();
  const refine = readRefine(search);
  const refined = Boolean(refine.q || refine.kind || refine.sort);
  const { isLoaded, isSignedIn } = useAuth();
  const detail = useCollection(slug);
  const picks = useCollectionPicks(
    slug,
    Boolean(isSignedIn) && detail.isSuccess,
    refineParams(refine),
  );
  const setRefine = (next: typeof refine) => {
    const q = refineQuery(next);
    navigate(q ? `${location}?${q}` : location, { replace: true });
  };
  const c = detail.data?.collection;
  usePageMeta(c?.title, c?.description);
  // Analytics: the collection opened, then each search or narrowing inside it once its results land.
  useEffect(() => {
    if (c) track("view_collection", { collection: c.slug, signed_in: Boolean(isSignedIn) });
  }, [c?.slug]); // eslint-disable-line react-hooks/exhaustive-deps
  const refinedTotal = picks.data?.pages[0]?.total;
  const reported = useRef("");
  useEffect(() => {
    if (!c || refinedTotal === undefined || picks.isFetching) return;
    const ev = listEvent(`collection:${c.slug}`, { q: refine.q ?? "", filters: refine.kind ? [String(refine.kind)] : [], sort: refine.sort ?? undefined }, refinedTotal);
    if (!ev || ev.key === reported.current) return;
    reported.current = ev.key;
    track(ev.name, ev.params);
  });

  if (detail.isLoading) return <CollectionSkeleton />;
  if (detail.isError || !c) {
    return (
      <div className="container py-10 sm:py-14">
        <PageNav fallback="/collections" fallbackLabel="Collections" />
        <EmptyState title="We couldn't find that collection">
          <p>It may have been renamed or taken down.</p>
          <Button asChild className="mt-5 rounded-full">
            <Link href="/collections">See all collections</Link>
          </Button>
        </EmptyState>
      </div>
    );
  }

  const loaded = picks.data?.pages.flatMap((p) => p.picks) ?? [];
  const signIn = signInHref(search ? `${location}?${search}` : location);

  return (
    <div className="container py-10 sm:py-14">
      <PageNav fallback="/collections" fallbackLabel="Collections" />

      <header className="grid items-center gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-10">
        <CollectionCover
          emoji={c.emoji}
          kinds={c.kinds}
          size="lg"
          className="aspect-[4/3] rounded-2xl"
        />
        <div className="min-w-0">
          <p className="label-caps text-muted-foreground">
            <Link
              href="/collections"
              className="rounded-sm hover:text-foreground"
            >
              Collection · <span lang="tr">Seçki</span>
            </Link>
          </p>
          <h1 className="type-page-title mt-3 text-balance">{c.title}</h1>
          {c.title_tr && c.title_tr !== c.title ? (
            <p lang="tr" className="mt-1 text-lg italic text-muted-foreground">
              {c.title_tr}
            </p>
          ) : null}
          {c.description ? (
            <p className="mt-4 max-w-prose text-pretty">{c.description}</p>
          ) : null}
          {c.description_tr ? (
            <p
              lang="tr"
              className="mt-1 max-w-prose text-pretty text-sm text-muted-foreground"
            >
              {c.description_tr}
            </p>
          ) : null}

          <dl className="mt-6 flex flex-wrap items-center gap-2">
            <div className="mr-2">
              <dt className="sr-only">Picks</dt>
              <dd className="font-display text-3xl font-semibold tabular-nums">
                {c.count.toLocaleString()}
              </dd>
            </div>
            <dt className="sr-only">By type</dt>
            {detail.data!.byKind.map(({ kind, count }) => (
              <dd
                key={kind}
                className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-sm"
              >
                <KindIcon kind={kind} className="h-3.5 w-3.5" />
                {PICK_KIND_LABELS[kind].plural}
                <span className="tabular-nums text-muted-foreground">
                  {count.toLocaleString()}
                </span>
              </dd>
            ))}
          </dl>

          <div className="mt-6 flex flex-wrap gap-3">
            {!isLoaded ? null : !isSignedIn ? (
              <>
                <Button asChild className="rounded-full">
                  <Link href={signIn}>
                    <Lock aria-hidden /> Sign in to see all{" "}
                    {picksLabel(c.count)}
                  </Link>
                </Button>
                <Button asChild variant="outline" className="rounded-full">
                  <Link
                    href={`/sign-up?redirect=${encodeURIComponent(location)}`}
                  >
                    Join free
                  </Link>
                </Button>
              </>
            ) : (
              <Button asChild variant="outline" className="rounded-full">
                <Link href={collectionFeedHref(c.search)}>
                  Open in the feed <ArrowRight aria-hidden />
                </Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <section aria-label="Picks in this collection" className="mt-12">
        {!isLoaded ? (
          <PickListSkeleton count={3} />
        ) : !isSignedIn ? (
          <LockedPreview covers={c.covers} count={c.count} signIn={signIn} />
        ) : (
          <>
            <CollectionToolbar
              value={refine}
              onChange={setRefine}
              search={c.search}
              kinds={detail.data!.byKind}
            />
            <div className="mb-4 mt-5 flex items-baseline gap-3">
              <p className="type-count tabular-nums" aria-live="polite">
                {picks.isFetching && !picks.isFetchingNextPage
                  ? "Searching…"
                  : picksLabel(picks.data?.pages[0]?.total ?? c.count)}
              </p>
              {refined ? (
                <button
                  type="button"
                  onClick={() => setRefine({ q: "" })}
                  className="rounded-sm text-sm font-medium underline underline-offset-4 hover:text-foreground"
                >
                  Clear all
                </button>
              ) : null}
            </div>
            <CollectionPicks picks={picks} loaded={loaded} refined={refined} />
          </>
        )}
      </section>

      <MoreCollections current={c.slug} locked={isLoaded && !isSignedIn} />
    </div>
  );
}

function CollectionPicks({
  picks,
  loaded,
  refined,
}: {
  picks: ReturnType<typeof useCollectionPicks>;
  loaded: Pick[];
  refined: boolean;
}) {
  if (picks.isLoading) return <PickListSkeleton count={6} />;
  if (picks.isError)
    return (
      <p className="text-muted-foreground">
        The picks didn't load. Try again in a moment.
      </p>
    );
  if (loaded.length === 0) {
    return (
      <EmptyState title={refined ? "Nothing matches" : "Nothing here yet"}>
        <p>
          {refined
            ? "Try other words, another tag, or clear the filters."
            : "Nothing matches this collection right now. Check back soon."}
        </p>
      </EmptyState>
    );
  }
  return (
    <>
      <div className={PICK_GRID}>
        {loaded.map((p, i) => (
          <PickCard key={p.id} pick={p} index={i + 1} />
        ))}
      </div>
      <LoadMore
        hasMore={Boolean(picks.hasNextPage)}
        loading={picks.isFetchingNextPage}
        onMore={() => picks.fetchNextPage()}
      />
    </>
  );
}

/** Signed out: the shape of what's inside, blurred, with the way in on top. Nothing of the picks' text is sent. */
function LockedPreview({
  covers,
  count,
  signIn,
}: {
  covers: CoverPicture[];
  count: number;
  signIn: string;
}) {
  const shown = Math.min(6, Math.max(3, count));
  return (
    <div className="relative">
      <div
        className={cn(PICK_GRID, "pointer-events-none select-none")}
        aria-hidden
      >
        {Array.from({ length: shown }, (_, i) => {
          const cover = covers[i % Math.max(1, covers.length)];
          const src = cover
            ? cover.images[0]
              ? imageSrc(cover.images[0], 320)
              : cover.image_url
            : null;
          return (
            <div
              key={i}
              className={cn(
                "overflow-hidden rounded-xl bg-card shadow-sm",
                i >= 3 && "hidden sm:block",
              )}
            >
              <div
                className={cn(
                  "aspect-[3/2] w-full",
                  cover ? KIND_BG[cover.kind] : "bg-muted",
                )}
              >
                {src ? (
                  <img
                    src={src}
                    alt=""
                    className="h-full w-full scale-110 object-cover blur-md"
                    referrerPolicy="no-referrer"
                  />
                ) : null}
              </div>
              <div className="space-y-2 p-4 blur-[2px]">
                <div className="h-4 w-1/3 rounded bg-muted" />
                <div className="h-5 w-3/4 rounded bg-muted" />
                <div className="h-4 w-full rounded bg-muted" />
              </div>
            </div>
          );
        })}
      </div>
      <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-background/20 via-background/70 to-background p-4">
        <div className="max-w-sm rounded-2xl border border-border bg-card p-6 text-center shadow-md">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-muted">
            <Lock className="h-5 w-5" aria-hidden />
          </span>
          <p className="type-section-title mt-3">For members</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in to open this collection and browse all {picksLabel(count)}.
            It's free, and you can share your own too.
          </p>
          <Button asChild className="mt-5 rounded-full">
            <Link href={signIn}>Sign in to open it</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Three other collections, to keep browsing. */
function MoreCollections({
  current,
  locked,
}: {
  current: string;
  locked: boolean;
}) {
  const all = useCollections();
  const others: CollectionSummary[] = (all.data?.collections ?? [])
    .filter((c) => c.slug !== current)
    .slice(0, 3);
  if (!others.length) return null;
  return (
    <section
      aria-labelledby="more-collections"
      className="mt-16 border-t border-border pt-10"
    >
      <div className="mb-5 flex items-baseline justify-between gap-4">
        <h2 id="more-collections" className="type-section-title">
          More collections
        </h2>
        <Link
          href="/collections"
          className="rounded-sm text-sm font-medium underline-offset-4 hover:underline"
        >
          See all
        </Link>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {others.map((c) => (
          <CollectionCard key={c.slug} collection={c} locked={locked} />
        ))}
      </div>
    </section>
  );
}

function CollectionSkeleton() {
  return (
    <div
      className="container py-10 sm:py-14"
      role="status"
      aria-label="Loading the collection"
    >
      <div className="mb-4 h-8 w-24 animate-pulse rounded-full bg-muted" />
      <div className="grid items-center gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-10">
        <div className="aspect-[4/3] animate-pulse rounded-2xl bg-muted" />
        <div className="space-y-3">
          <div className="h-4 w-32 animate-pulse rounded bg-muted" />
          <div className="h-10 w-3/4 animate-pulse rounded bg-muted" />
          <div className="h-5 w-1/2 animate-pulse rounded bg-muted" />
          <div className="h-16 w-full animate-pulse rounded bg-muted" />
        </div>
      </div>
      <div className="mt-12">
        <PickListSkeleton count={3} />
      </div>
    </div>
  );
}
