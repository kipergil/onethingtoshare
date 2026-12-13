import { Show, useAuth } from "@clerk/react";
import { ArrowRight, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { Link, useParams, useSearch } from "wouter";
import { categoryLabel, isCategoryOf } from "@shared/categories";
import { isPickKind, PICK_KINDS } from "@shared/enums";
import { feedShowParam, isCustomFeed, parseFeedFilters, shownKinds } from "@shared/feed";
import { FeedCustomizer } from "@/components/feed-customizer";
import { CategoryFilter } from "@/components/category-tags";
import { EmptyState } from "@/components/empty-state";
import { KindTabs } from "@/components/kind-tabs";
import { PICK_GRID, PickCard } from "@/components/pick-card";
import { PickListSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { kindPlural } from "@/lib/format";
import { useFeed, useMe, useUpdateProfile } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { useNewPickHref } from "@/lib/new-pick-href";
import NotFound from "./not-found";

export default function FeedPage() {
  const params = useParams<{ kind?: string }>();
  const kind = params.kind && isPickKind(params.kind) ? params.kind : undefined;
  // An unknown ?category= is ignored rather than sent: the feed of the whole kind shows instead.
  const wanted = new URLSearchParams(useSearch()).get("category");
  const category = kind && wanted && isCategoryOf(kind, wanted) ? wanted : undefined;
  // A signed-in member's feed choice; until it's known, wait rather than flash everything.
  const { isSignedIn } = useAuth();
  const me = useMe(isSignedIn === true);
  const saved = me.data?.member.feed_filters ?? [];
  const selection = parseFeedFilters(saved);
  const custom = isCustomFeed(selection);
  const waiting = isSignedIn === true && !me.data && !me.isError;
  const feed = useFeed(kind, category, feedShowParam(saved), !waiting);
  const update = useUpdateProfile();
  const [customizing, setCustomizing] = useState(false);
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
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Show when="signed-out">
            <Button asChild size="lg" className="rounded-full">
              <Link href="/sign-up">
                Share your one thing <ArrowRight />
              </Link>
            </Button>
          </Show>
          <Show when="signed-in">
            <Button asChild size="lg" className="rounded-full">
              <Link href={newPickHref}>
                Share your one thing <ArrowRight />
              </Link>
            </Button>
          </Show>
          <Link href="/how-it-works" className="text-sm font-semibold underline-offset-4 hover:underline">
            How it works
          </Link>
        </div>
      </section>

      <div className="mt-10">
        <KindTabs
          active={kind}
          kinds={custom ? shownKinds(selection) : PICK_KINDS}
          allLabel={custom ? "Your feed" : "Everything"}
          trailing={
            isSignedIn ? (
              <button
                type="button"
                aria-expanded={customizing}
                onClick={() => setCustomizing((c) => !c)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-dashed px-3.5 py-1.5 text-sm font-medium active:scale-[0.97]",
                  customizing ? "border-foreground/60 text-foreground" : "border-border text-foreground/70 hover:border-foreground/40 hover:text-foreground",
                )}
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden />
                Customize
              </button>
            ) : null
          }
        />
        {customizing && me.data ? (
          <div className="mt-3">
            <FeedCustomizer
              saved={saved}
              saving={update.isPending}
              error={update.error?.message}
              onClose={() => setCustomizing(false)}
              onSave={(entries) => update.mutate({ feed_filters: entries }, { onSuccess: () => setCustomizing(false) })}
            />
          </div>
        ) : null}
        {kind ? (
          <div className="mt-3">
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
          ) : custom && !kind ? (
            <EmptyState title="Nothing in your feed yet">
              Nothing matches the types you chose.{" "}
              <button type="button" onClick={() => setCustomizing(true)} className="font-semibold text-accent underline-offset-4 hover:underline">
                Customize your feed
              </button>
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
