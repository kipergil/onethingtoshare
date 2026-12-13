import { Show, useAuth } from "@clerk/react";
import { ArrowRight, Image as ImageIcon, Link2, SlidersHorizontal } from "lucide-react";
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
import NotFound from "./not-found";

export default function FeedPage() {
  const params = useParams<{ kind?: string }>();
  const kind = params.kind && isPickKind(params.kind) ? params.kind : undefined;
  // An unknown ?category= is ignored rather than sent: the feed of the whole kind shows instead.
  const search = new URLSearchParams(useSearch());
  const wanted = search.get("category");
  // ?img=1 / ?link=1: only picks with a picture / a link. (?top=1, top picks only, still works from old links.)
  const flags = { top: search.get("top") === "1", img: search.get("img") === "1", link: search.get("link") === "1" };
  const [path] = useLocation();
  const toggleHref = (name: "img" | "link") => {
    const next = new URLSearchParams(search);
    if (flags[name]) next.delete(name);
    else next.set(name, "1");
    const qs = next.toString();
    return qs ? `${path}?${qs}` : path;
  };
  const clearFlagsHref = (() => {
    const next = new URLSearchParams(search);
    for (const f of ["top", "img", "link"]) next.delete(f);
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
  const feed = useFeed(kind, category, feedShowParam(saved), !waiting, flags);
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
          {kind ? "The ones people swear by." : "Share what you'd recommend."}
        </h1>
        <p className="mt-4 max-w-xl text-lg text-foreground/80">
          {kind
            ? "The ones people here genuinely rate — each shared with a reason. Got one of your own? Add it."
            : "One pick, one line on why. Find your next favourite in what others pass on."}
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
          kinds={custom ? shownKinds(selection) : FILTER_KIND_ORDER}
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
          {(
            [
              ["img", ImageIcon, "With a picture"],
              ["link", Link2, "With a link"],
            ] as const
          ).map(([name, Icon, label]) => (
            <Link
              key={name}
              href={toggleHref(name)}
              aria-pressed={flags[name]}
              className={cn(
                "inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-[0.8rem] font-semibold active:scale-[0.97]",
                flags[name] ? "border-primary bg-primary text-primary-foreground" : "border-border bg-paper text-foreground/80 hover:border-foreground/40",
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden />
              {label}
            </Link>
          ))}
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
          flags.top || flags.img || flags.link ? (
            <EmptyState title="Nothing matches these filters">
              <Link href={clearFlagsHref} className="font-semibold text-accent underline-offset-4 hover:underline">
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
            <div className={PICK_GRID}>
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
