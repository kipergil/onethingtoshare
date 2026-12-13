import { Heart } from "lucide-react";
import { Link } from "wouter";
import { EmptyState } from "@/components/empty-state";
import { PickCard } from "@/components/pick-card";
import { PickListSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { useFavorites } from "@/lib/queries";

/** /favorites — everything the signed-in member has liked, most recently liked first. */
export default function FavoritesPage() {
  const favorites = useFavorites();
  const picks = favorites.data?.picks ?? [];

  return (
    <div className="container py-10 sm:py-14">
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
        ) : favorites.data && !favorites.data.available ? (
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
              {picks.length} {picks.length === 1 ? "item" : "items"}
            </p>
            <div className="grid gap-4 lg:grid-cols-2">
              {picks.map((p, i) => (
                <PickCard key={p.id} pick={p} index={i + 1} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
