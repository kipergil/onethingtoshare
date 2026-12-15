import { useAuth } from "@clerk/react";
import { Lock } from "lucide-react";
import { Link } from "wouter";
import { CollectionCard, CollectionCardSkeleton } from "@/components/collection-card";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PageNav } from "@/components/page-nav";
import { Button } from "@/components/ui/button";
import { useCollections } from "@/lib/queries";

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
  const featured = all.filter((c) => c.featured).slice(0, 3);
  const rest = all.filter((c) => !featured.includes(c));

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
              <Link href="/sign-in?redirect=%2Fcollections">Sign in to open them</Link>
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
                <h2 id="all-collections" className="label-caps mb-4 text-muted-foreground">
                  {featured.length ? "More collections" : "All collections"} <span className="tabular-nums">({rest.length})</span>
                </h2>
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
