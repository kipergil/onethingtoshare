import { Heart } from "lucide-react";
import { Link } from "wouter";
import { EmptyState } from "@/components/empty-state";
import { LoadMore } from "@/components/load-more";
import { PICK_GRID, PickCard } from "@/components/pick-card";
import { PickListSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { useFavorites } from "@/lib/queries";
import { PageNav } from "@/components/page-nav";

/** /favorites — everything the signed-in member has liked, most recently liked first. */
export default function FavoritesPage() {
  const favorites = useFavorites();
  const pages = favorites.data?.pages ?? [];
  const picks = pages.flatMap((p) => p.picks);
  const first = pages[0];
  const total = first?.total ?? 0;

  return (
    <div className="container py-10 sm:py-14">
      <PageNav />
      <p className="label-caps text-muted-foreground">Your favorites</p>
      <h1 className="mt-2 font-display text-5xl font-semibold tracking-tight sm:text-6xl">Things you liked</h1>
      <p className="mt-3 max-w-xl text-muted-foreground">
        Tap the <Heart aria-label="heart" className="inline h-4 w-4 align-[-2px]" /> on any item to keep it here.
      </p>

      <div className="mt-8">
        {favorites.isLoading ? (
          <PickListSkeleton count={4} />
        ) : favorites.isError ? (
          <p className="text-muted-foreground">Your favorites didn't load. Try again in a moment.</p>
        ) : first && !first.available ? (
          <EmptyState title="Favorites are on their way">Likes are being set up. Check back in a few minutes.</EmptyState>
        ) : picks.length === 0 ? (
          <EmptyState title="No favorites yet">
            <p>When you like something someone shared, it shows up here.</p>
            <Button asChild className="mt-5 rounded-full">
              <Link href="/">Browse the feed</Link>
            </Button>
          </EmptyState>
        ) : (
          <>
            <p className="mb-4 text-sm text-muted-foreground tabular-nums">
              {total.toLocaleString()} {total === 1 ? "item" : "items"}
            </p>
            <div className={PICK_GRID}>
              {picks.map((p, i) => (
                <PickCard key={p.id} pick={p} index={i + 1} />
              ))}
            </div>
            <LoadMore hasMore={Boolean(favorites.hasNextPage)} loading={favorites.isFetchingNextPage} onMore={() => favorites.fetchNextPage()} />
          </>
        )}
      </div>
    </div>
  );
}
