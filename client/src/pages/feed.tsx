import { Show } from "@clerk/react";
import { ArrowRight } from "lucide-react";
import { Link, useParams, useSearch } from "wouter";
import { categoryLabel, isCategoryOf } from "@shared/categories";
import { isPickKind, PICK_KIND_PROMPTS } from "@shared/enums";
import { CategoryFilter } from "@/components/category-tags";
import { EmptyState } from "@/components/empty-state";
import { KindTabs } from "@/components/kind-tabs";
import { PickCard } from "@/components/pick-card";
import { PickListSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { kindPlural } from "@/lib/format";
import { useFeed } from "@/lib/queries";
import { useNewPickHref } from "@/lib/new-pick-href";
import NotFound from "./not-found";

export default function FeedPage() {
  const params = useParams<{ kind?: string }>();
  const kind = params.kind && isPickKind(params.kind) ? params.kind : undefined;
  // An unknown ?category= is ignored rather than sent: the feed of the whole kind shows instead.
  const wanted = new URLSearchParams(useSearch()).get("category");
  const category = kind && wanted && isCategoryOf(kind, wanted) ? wanted : undefined;
  const feed = useFeed(kind, category);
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
          {kind ? PICK_KIND_PROMPTS[kind] : "One film, one book, one place."}
        </h1>
        <p className="mt-4 max-w-xl text-lg text-foreground/80">
          Films, books, places, finds from the supermarket shelf — the things people think are worth passing on.
        </p>
        <Show when="signed-out">
          <Button asChild size="lg" className="mt-6 rounded-full">
            <Link href="/sign-up">
              Share your one thing <ArrowRight />
            </Link>
          </Button>
        </Show>
      </section>

      <div className="mt-10">
        <KindTabs active={kind} />
        {kind ? (
          <div className="mt-3">
            <CategoryFilter kind={kind} active={category} />
          </div>
        ) : null}
      </div>

      <section className="mt-6" aria-live="polite" aria-busy={feed.isLoading}>
        {feed.isLoading ? (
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
            <div className="grid gap-4 lg:grid-cols-2">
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
