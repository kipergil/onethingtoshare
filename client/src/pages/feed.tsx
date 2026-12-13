import { Show, useAuth } from "@clerk/react";
import { ArrowRight, Layers, SlidersHorizontal, Star } from "lucide-react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { categoryLabel, isCategoryOf } from "@shared/categories";
import { isPickKind, PICK_KINDS } from "@shared/enums";
import { feedShowParam, isCustomFeed, parseFeedFilters, shownKinds } from "@shared/feed";
import { CategoryFilter } from "@/components/category-tags";
import { EmptyState } from "@/components/empty-state";
import { KindTabs } from "@/components/kind-tabs";
import { PICK_GRID, PickCard } from "@/components/pick-card";
import { PickListSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { kindPlural } from "@/lib/format";
import { useFeed, useMe } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { useNewPickHref } from "@/lib/new-pick-href";
import NotFound from "./not-found";

export default function FeedPage() {
  const params = useParams<{ kind?: string }>();
  const kind = params.kind && isPickKind(params.kind) ? params.kind : undefined;
  // An unknown ?category= is ignored rather than sent: the feed of the whole kind shows instead.
  const search = new URLSearchParams(useSearch());
  const wanted = search.get("category");
  // ?top=1: only picks that are someone's one.
  const top = search.get("top") === "1";
  const [path] = useLocation();
  const topHref = (() => {
    const next = new URLSearchParams(search);
    if (top) next.delete("top");
    else next.set("top", "1");
    const qs = next.toString();
    return qs ? `${path}?${qs}` : path;
  })();
  const category = kind && wanted && isCategoryOf(kind, wanted) ? wanted : undefined;
  // A signed-in member's feed choice; until it's known, wait rather than flash everything.
  const { isSignedIn } = useAuth();
  const me = useMe(isSignedIn === true);
  const saved = me.data?.member.feed_filters ?? [];
  const selection = parseFeedFilters(saved);
  const custom = isCustomFeed(selection);
  const waiting = isSignedIn === true && !me.data && !me.isError;
  const feed = useFeed(kind, category, feedShowParam(saved), !waiting, top);
  const newPickHref = useNewPickHref();
  if (params.kind && !kind) return <NotFound />;
  const picks = feed.data?.pages.flatMap((p) => p.picks) ?? [];

  return (
    <div className="container py-10 sm:py-14">
      <section className="max-w-3xl">
        <p className="label-caps text-muted-foreground">
          {kind ? kindPlural(kind) : "The feed"}
          {kind && category ? ` · ${categoryLabel(kind, category)}` : ""}
        </p>
        <h1 className="mt-3 font-display text-5xl font-semibold leading-[0.95] tracking-tight sm:text-7xl">
          {kind ? "The ones people swear by." : "What's the one thing you'd tell a friend about?"}
        </h1>
        <p className="mt-4 max-w-xl text-lg text-foreground/80">
          {kind
            ? "The ones people here genuinely rate — each shared with a reason. Got one of your own? Add it."
            : "Everyone has a few things they can't stop recommending. Share yours with a line on why, and find your next favourite in what others pass on."}
        </p>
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

      <div className="mt-10">
        <KindTabs
          active={kind}
          kinds={custom ? shownKinds(selection) : PICK_KINDS}
          allLabel={custom ? "Your feed" : "Everything"}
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
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Link
            href={kind ? `/discover?kind=${kind}` : "/discover"}
            className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full bg-foreground px-3 text-[0.8rem] font-semibold text-background hover:bg-foreground/85 active:scale-[0.97]"
          >
            <Layers className="h-3.5 w-3.5" aria-hidden />
            Discover mode
          </Link>
          <Link
            href={topHref}
            aria-current={top ? "true" : undefined}
            className={cn(
              "inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-[0.8rem] font-semibold active:scale-[0.97]",
              top ? "border-accent bg-accent text-accent-foreground" : "border-accent/40 text-accent hover:bg-accent/10",
            )}
          >
            <Star className={cn("h-3.5 w-3.5", top && "fill-current")} aria-hidden />
            Top picks only
          </Link>
        </div>
        {kind ? (
          <div className="mt-2">
            <CategoryFilter kind={kind} active={category} />
          </div>
        ) : null}
      </div>

      <section className="mt-6" aria-live="polite" aria-busy={feed.isPending}>
        {feed.isPending ? (
          <PickListSkeleton count={6} />
        ) : feed.isError ? (
          <EmptyState title="The feed didn't load">Try again in a moment.</EmptyState>
        ) : picks.length === 0 ? (
          category && kind ? (
            <EmptyState title={`Nothing in ${categoryLabel(kind, category)} yet`}>
              <Link href={`/kind/${kind}`} className="font-semibold text-accent underline-offset-4 hover:underline">
                See all {kindPlural(kind).toLowerCase()}
              </Link>
            </EmptyState>
          ) : top ? (
            <EmptyState title="No top picks here yet">
              Top picks are the ones people mark as their one.{" "}
              <Link href={topHref} className="font-semibold text-accent underline-offset-4 hover:underline">
                Show everything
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
            <div className={PICK_GRID}>
              {picks.map((p, i) => (
                <PickCard key={p.id} pick={p} index={i + 1} />
              ))}
            </div>
            {feed.hasNextPage ? (
              <div className="mt-8 flex justify-center">
                <Button variant="outline" className="rounded-full" onClick={() => feed.fetchNextPage()} disabled={feed.isFetchingNextPage}>
                  {feed.isFetchingNextPage ? "Loading…" : "Show more"}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
