import { useAuth } from "@clerk/react";
import { track } from "@/lib/analytics";
import { ArrowUpRight, Heart, Layers, Lock, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { FILTER_KIND_ORDER, isPickKind, type PickKind } from "@shared/enums";
import { DiscoverDeck } from "@/components/discover-deck";
import { EmptyState } from "@/components/empty-state";
import { KindIcon } from "@/components/kind-icon";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { loadSkips, saveSkips } from "@/lib/discover";
import { kindChip, kindPlural } from "@/lib/format";
import { useDiscover, useDiscoverLike, useMe } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { PageNav } from "@/components/page-nav";
import { PreviewWall } from "@/components/preview-wall";
import { useSignInHref } from "@/lib/sign-in";

// A signed-out visitor's likes stay on the card: nothing is saved until they sign in.
const keepLocally = () => Promise.resolve();

const store = () =>
  typeof window === "undefined" ? undefined : window.localStorage;

/** /discover — swipe through other members' picks one at a time: right to like, left to skip. */
export default function DiscoverPage() {
  const search = new URLSearchParams(useSearch());
  const raw = search.get("kind");
  const kind: PickKind | undefined = isPickKind(raw) ? raw : undefined;
  const [, navigate] = useLocation();

  const { isSignedIn } = useAuth();
  const me = useMe(Boolean(isSignedIn));
  const memberId = me.data?.member.id;
  const discover = useDiscover(kind);
  const { like, unlike } = useDiscoverLike();
  const preview = Boolean(discover.data?.preview);
  const signInLink = useSignInHref();
  // Signed in, the deck waits for the member (their skips are stored under their id). It never
  // waits for Clerk itself: until it loads, the first look is shown, and it refetches once it knows.
  const waiting = discover.isPending || (isSignedIn && me.isPending);

  const [skips, setSkips] = useState<string[]>([]);
  useEffect(() => {
    if (memberId) setSkips(loadSkips(store(), memberId));
  }, [memberId]);
  const changeSkips = useCallback(
    (next: string[]) => {
      if (next.length > skips.length) track("discover_swipe", { direction: "skip", kind: kind ?? "all", preview });
      setSkips(next);
      if (memberId) saveSkips(store(), memberId, next);
    },
    [memberId, skips.length, kind, preview],
  );
  const likeAndCount = (id: string) => {
    track("discover_swipe", { direction: "like", kind: kind ?? "all", preview, item_id: id });
    return (preview ? keepLocally : like)(id);
  };

  const picks = discover.data?.picks ?? [];
  const skippedHere = picks.filter((p) => skips.includes(p.id)).length;

  return (
    <div className="container py-4 sm:py-12">
      <PageNav className="mb-2" />
      {/* Compact on phones, so the cards fit under it; centred like every page's top. */}
      <header className="mx-auto flex max-w-3xl flex-col items-center text-center">
        <p className="label-caps hidden text-muted-foreground sm:block">
          Discover
        </p>
        <h1 className="type-page-title sm:mt-3">Find your next one</h1>
        <p className="type-lead mt-2 max-w-xl sm:mt-4">
          Things from other members, one card at a time. Decide on each and the
          next one comes up.
        </p>
      </header>

      {preview ? (
        <p className="mx-auto mt-3 flex max-w-xl items-center justify-center gap-1.5 text-center text-xs text-muted-foreground sm:text-sm">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>
            A first look at {discover.data?.picks.length ?? 0} cards. Likes
            aren't saved until you{" "}
            <Link
              href={signInLink}
              className="font-medium text-foreground underline underline-offset-4"
            >
              sign in
            </Link>
            .
          </span>
        </p>
      ) : null}

      <nav
        aria-label="What to discover"
        className="mt-3 flex flex-wrap justify-center gap-1.5 sm:mt-6"
      >
        <KindChip active={!kind} onClick={() => { track("discover_kind", { kind: "all" }); navigate("/discover"); }}>
          <Layers className="h-3.5 w-3.5" aria-hidden /> Everything
        </KindChip>
        {FILTER_KIND_ORDER.map((k) => (
          <KindChip
            key={k}
            active={kind === k}
            onClick={() => {
              track("discover_kind", { kind: k });
              navigate(`/discover?kind=${k}`);
            }}
          >
            <KindIcon kind={k} className="h-3.5 w-3.5" strokeWidth={2} />
            <span className="sr-only sm:not-sr-only">{kindPlural(k)}</span>
            <span aria-hidden className="sm:hidden">
              {kindChip(k)}
            </span>
          </KindChip>
        ))}
      </nav>

      <div className="mt-4 sm:mt-6" aria-busy={waiting}>
        {waiting ? (
          <DeckSkeleton />
        ) : discover.isError ? (
          <EmptyState title="Discover didn't load">
            Try again in a moment.
          </EmptyState>
        ) : discover.data && !discover.data.available ? (
          <EmptyState title="Discover is on its way">
            Likes are being set up. Check back in a few minutes.
          </EmptyState>
        ) : (
          <DiscoverDeck
            key={kind ?? "all"}
            picks={picks}
            skips={skips}
            onSkipsChange={changeSkips}
            onLike={likeAndCount}
            onUnlike={preview ? keepLocally : unlike}
            empty={
              preview && (discover.data?.total ?? 0) > picks.length ? (
                <PreviewWall
                  total={discover.data?.total}
                  shown={picks.length}
                  noun="cards"
                  className="mt-0"
                />
              ) : (
                <EmptyState
                  title={
                    picks.length
                      ? "You've seen everything"
                      : "Nothing new here yet"
                  }
                >
                  <p>
                    {picks.length
                      ? "That's every new thing for now. Come back when people share more."
                      : kind
                        ? `No new ${kindPlural(kind).toLowerCase()} from other members yet.`
                        : "When other members share something you haven't liked, it shows up here."}
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {skippedHere ? (
                      <Button
                        variant="outline"
                        className="rounded-full"
                        onClick={() =>
                          changeSkips(
                            skips.filter(
                              (id) => !picks.some((p) => p.id === id),
                            ),
                          )
                        }
                      >
                        Show the {skippedHere} I skipped
                      </Button>
                    ) : null}
                    <Button asChild className="rounded-full">
                      <Link href="/favorites">See your favorites</Link>
                    </Button>
                  </div>
                </EmptyState>
              )
            }
          />
        )}
      </div>

      {/* How it works, under the cards: the deck comes first on a phone screen. */}
      <ul
        aria-label="How to use it"
        className="mx-auto mt-6 flex max-w-3xl flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-muted-foreground sm:text-sm"
      >
        <li>
          <Heart
            aria-hidden
            className="mr-1 inline h-3.5 w-3.5 fill-current align-[-2px] text-accent"
          />
          <strong className="font-semibold text-foreground">Like</strong>: swipe
          right, ♥ or →. It's saved to your favorites.
        </li>
        <li>
          <X aria-hidden className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
          <strong className="font-semibold text-foreground">Skip</strong>: swipe
          left, ✕ or ←.
        </li>
        <li>
          <RotateCcw
            aria-hidden
            className="mr-1 inline h-3.5 w-3.5 align-[-2px]"
          />
          <strong className="font-semibold text-foreground">Undo</strong> takes
          back the last one.
        </li>
        <li>
          <ArrowUpRight
            aria-hidden
            className="mr-1 inline h-3.5 w-3.5 align-[-2px]"
          />
          <strong className="font-semibold text-foreground">Details</strong>{" "}
          opens the full story beside the cards.
        </li>
      </ul>
    </div>
  );
}

function KindChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[0.8rem] font-semibold active:scale-[0.97]",
        active
          ? "border-foreground bg-foreground text-background"
          : "border-border text-foreground/80 hover:border-foreground/40",
      )}
    >
      {children}
    </button>
  );
}

function DeckSkeleton() {
  return (
    <div className="mx-auto w-full max-w-md" aria-hidden>
      <div className="overflow-hidden rounded-2xl bg-card shadow-lg">
        <Skeleton className="aspect-[3/2] max-h-[28dvh] w-full rounded-none sm:aspect-[4/3] sm:max-h-none" />
        <div className="p-4">
          <div className="flex gap-1.5">
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-5 w-14 rounded-full" />
          </div>
          <Skeleton className="mt-3 h-7 w-3/4" />
          <Skeleton className="mt-1.5 h-3.5 w-1/3" />
          <Skeleton className="mt-3 h-3 w-full" />
          <Skeleton className="mt-1.5 h-3 w-2/3" />
        </div>
      </div>
      <div className="mt-5 flex items-center justify-center gap-5">
        <Skeleton className="h-16 w-16 rounded-full" />
        <Skeleton className="h-11 w-11 rounded-full" />
        <Skeleton className="h-16 w-16 rounded-full" />
      </div>
    </div>
  );
}
