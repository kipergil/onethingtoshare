import { useAuth } from "@clerk/react";
import { ArrowRight, Lock } from "lucide-react";
import { Link, useLocation } from "wouter";
import { PICK_KIND_LABELS } from "@shared/enums";
import type { CollectionCover, CollectionSummary } from "@shared/types";
import { imageSrc } from "@shared/images";
import { CollectionCard, CollectionMosaic, collectionFeedHref, picksLabel } from "@/components/collection-card";
import { EmptyState } from "@/components/empty-state";
import { KindIcon } from "@/components/kind-icon";
import { LoadMore } from "@/components/load-more";
import { PageNav } from "@/components/page-nav";
import { PICK_GRID, PickCard } from "@/components/pick-card";
import { KIND_BG } from "@/components/pick-cover";
import { PickListSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { useCollection, useCollectionPicks, useCollections } from "@/lib/queries";
import { cn } from "@/lib/utils";

/**
 * /collections/:slug — one collection. Everyone sees what it is and how many picks it holds;
 * members see the picks themselves, exactly as the feed lists them.
 */
export default function CollectionPage({ params }: { params: { slug: string } }) {
  const slug = params.slug;
  const [location] = useLocation();
  const { isLoaded, isSignedIn } = useAuth();
  const detail = useCollection(slug);
  const picks = useCollectionPicks(slug, Boolean(isSignedIn) && detail.isSuccess);
  const c = detail.data?.collection;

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
  const signIn = `/sign-in?redirect=${encodeURIComponent(location)}`;

  return (
    <div className="container py-10 sm:py-14">
      <PageNav fallback="/collections" fallbackLabel="Collections" />

      <header className="grid items-center gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-10">
        <CollectionMosaic covers={c.covers} kinds={c.kinds} width={480} className="aspect-[4/3] rounded-2xl shadow-sm" />
        <div className="min-w-0">
          <p className="label-caps text-muted-foreground">
            <Link href="/collections" className="rounded-sm hover:text-foreground">
              Collection · <span lang="tr">Seçki</span>
            </Link>
          </p>
          <h1 className="type-page-title mt-3 text-balance">
            {c.emoji ? (
              <span className="mr-2" aria-hidden>
                {c.emoji}
              </span>
            ) : null}
            {c.title}
          </h1>
          {c.title_tr && c.title_tr !== c.title ? (
            <p lang="tr" className="mt-1 text-lg italic text-muted-foreground">
              {c.title_tr}
            </p>
          ) : null}
          {c.description ? <p className="mt-4 max-w-prose text-pretty">{c.description}</p> : null}
          {c.description_tr ? (
            <p lang="tr" className="mt-1 max-w-prose text-pretty text-sm text-muted-foreground">
              {c.description_tr}
            </p>
          ) : null}

          <dl className="mt-6 flex flex-wrap items-center gap-2">
            <div className="mr-2">
              <dt className="sr-only">Picks</dt>
              <dd className="font-display text-3xl font-semibold tabular-nums">{c.count.toLocaleString()}</dd>
            </div>
            <dt className="sr-only">By type</dt>
            {detail.data!.byKind.map(({ kind, count }) => (
              <dd key={kind} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-sm">
                <KindIcon kind={kind} className="h-3.5 w-3.5" />
                {PICK_KIND_LABELS[kind].plural}
                <span className="tabular-nums text-muted-foreground">{count.toLocaleString()}</span>
              </dd>
            ))}
          </dl>

          <div className="mt-6 flex flex-wrap gap-3">
            {!isLoaded ? null : !isSignedIn ? (
              <>
                <Button asChild className="rounded-full">
                  <Link href={signIn}>
                    <Lock aria-hidden /> Sign in to see all {picksLabel(c.count)}
                  </Link>
                </Button>
                <Button asChild variant="outline" className="rounded-full">
                  <Link href={`/sign-up?redirect=${encodeURIComponent(location)}`}>Join free</Link>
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
        ) : picks.isLoading ? (
          <PickListSkeleton count={6} />
        ) : picks.isError ? (
          <p className="text-muted-foreground">The picks didn't load. Try again in a moment.</p>
        ) : loaded.length === 0 ? (
          <EmptyState title="Nothing here yet">
            <p>Nothing matches this collection right now. Check back soon.</p>
          </EmptyState>
        ) : (
          <>
            <p className="type-count mb-4 tabular-nums">{picksLabel(picks.data?.pages[0]?.total ?? c.count)}</p>
            <div className={PICK_GRID}>
              {loaded.map((p, i) => (
                <PickCard key={p.id} pick={p} index={i + 1} />
              ))}
            </div>
            <LoadMore hasMore={Boolean(picks.hasNextPage)} loading={picks.isFetchingNextPage} onMore={() => picks.fetchNextPage()} />
          </>
        )}
      </section>

      <MoreCollections current={c.slug} locked={isLoaded && !isSignedIn} />
    </div>
  );
}

/** Signed out: the shape of what's inside, blurred, with the way in on top. Nothing of the picks' text is sent. */
function LockedPreview({ covers, count, signIn }: { covers: CollectionCover[]; count: number; signIn: string }) {
  const shown = Math.min(6, Math.max(3, count));
  return (
    <div className="relative">
      <div className={cn(PICK_GRID, "pointer-events-none select-none")} aria-hidden>
        {Array.from({ length: shown }, (_, i) => {
          const cover = covers[i % Math.max(1, covers.length)];
          const src = cover ? (cover.images[0] ? imageSrc(cover.images[0], 320) : cover.image_url) : null;
          return (
            <div key={i} className={cn("overflow-hidden rounded-xl bg-card shadow-sm", i >= 3 && "hidden sm:block")}>
              <div className={cn("aspect-[3/2] w-full", cover ? KIND_BG[cover.kind] : "bg-muted")}>
                {src ? <img src={src} alt="" className="h-full w-full scale-110 object-cover blur-md" referrerPolicy="no-referrer" /> : null}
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
            Sign in to open this collection and browse all {picksLabel(count)}. It's free, and you can share your own too.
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
function MoreCollections({ current, locked }: { current: string; locked: boolean }) {
  const all = useCollections();
  const others: CollectionSummary[] = (all.data?.collections ?? []).filter((c) => c.slug !== current).slice(0, 3);
  if (!others.length) return null;
  return (
    <section aria-labelledby="more-collections" className="mt-16 border-t border-border pt-10">
      <div className="mb-5 flex items-baseline justify-between gap-4">
        <h2 id="more-collections" className="type-section-title">
          More collections
        </h2>
        <Link href="/collections" className="rounded-sm text-sm font-medium underline-offset-4 hover:underline">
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
    <div className="container py-10 sm:py-14" role="status" aria-label="Loading the collection">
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
