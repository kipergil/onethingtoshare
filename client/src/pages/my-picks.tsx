import { Pencil, Plus, Trash2 } from "lucide-react";
import { Link } from "wouter";
import { PICK_KINDS, PICK_KIND_PROMPTS } from "@shared/enums";
import type { Pick } from "@shared/types";
import { EmptyState } from "@/components/empty-state";
import { LoadMore } from "@/components/load-more";
import { KindIcon } from "@/components/kind-icon";
import { PICK_GRID, PickCard } from "@/components/pick-card";
import { KIND_BG } from "@/components/pick-cover";
import { PickListSkeleton, SlotGridSkeleton } from "@/components/skeletons";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { kindLabel } from "@/lib/format";
import { useDeletePick, useMe, useMyPicks } from "@/lib/queries";
import { cn } from "@/lib/utils";

function DeleteButton({ pick }: { pick: Pick }) {
  const del = useDeletePick();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Delete ${pick.title}`}
          className="h-8 w-8"
        >
          <Trash2 />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove “{pick.title}”?</AlertDialogTitle>
          <AlertDialogDescription>
            It disappears from the feed and your profile. This can't be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => del.mutate(pick.id)}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            Remove
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export default function MyPicksPage() {
  const me = useMe();
  const picks = useMyPicks();
  const pages = picks.data?.pages ?? [];
  const list = pages.flatMap((p) => p.picks);
  const total = pages[0]?.total ?? 0;
  const countOf = (k: (typeof PICK_KINDS)[number]) => pages[0]?.counts[k] ?? 0;

  return (
    <div className="container py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps text-muted-foreground">Your picks</p>
          <h1 className="mt-2 font-display text-5xl font-semibold tracking-tight sm:text-6xl">
            One thing at a time
          </h1>
        </div>
        {me.data ? (
          <Button asChild variant="outline" size="sm" className="rounded-full">
            <Link href={`/u/${me.data.member.username}`}>View profile</Link>
          </Button>
        ) : null}
      </div>

      <section className="mt-8" aria-label="Share something new">
        {picks.isLoading ? (
          <SlotGridSkeleton />
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {PICK_KINDS.map((k) => {
              const held = countOf(k);
              return (
                <li key={k}>
                  <Link
                    href={`/new?kind=${k}`}
                    className={cn(
                      "flex h-full min-h-28 flex-col justify-between rounded-lg p-4",
                      held > 0
                        ? cn(KIND_BG[k], "text-kind-ink")
                        : "border border-dashed border-border bg-paper hover:border-foreground/40",
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="label-caps">{kindLabel(k)}</span>
                      {held > 0 ? (
                        <span className="text-xs font-semibold tabular-nums">
                          {held}
                        </span>
                      ) : null}
                    </span>
                    {held === 0 ? (
                      <span className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
                        <KindIcon
                          kind={k}
                          className="mt-0.5 h-4 w-4 shrink-0"
                          strokeWidth={1.5}
                        />
                        {PICK_KIND_PROMPTS[k]}
                      </span>
                    ) : (
                      <KindIcon
                        kind={k}
                        className="mt-3 h-5 w-5 opacity-80"
                        strokeWidth={1.5}
                      />
                    )}
                    <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold">
                      <Plus className="h-3 w-3" aria-hidden />{" "}
                      {held === 0 ? "Share" : "Add another"}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mt-12" aria-label="Everything you've shared">
        <div className="mb-4 flex items-center gap-3">
          <h2 className="label-caps">
            Everything you've shared
            {total ? (
              <span className="tabular-nums text-muted-foreground">
                {" "}
                · {total.toLocaleString()}
              </span>
            ) : null}
          </h2>
          <span className="rule" />
        </div>
        {picks.isLoading ? (
          <PickListSkeleton count={2} />
        ) : !list.length ? (
          <EmptyState title="You haven't shared anything yet">
            Pick a kind above and tell people about your one thing.
          </EmptyState>
        ) : (
          <>
            <div className={PICK_GRID}>
              {list.map((p, i) => (
                <PickCard
                  key={p.id}
                  pick={p}
                  index={i + 1}
                  showMember={false}
                  actions={
                    <>
                      <Button
                        asChild
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={`Edit ${p.title}`}
                      >
                        <Link href={`/picks/${p.id}/edit`}>
                          <Pencil />
                        </Link>
                      </Button>
                      <DeleteButton pick={p} />
                    </>
                  }
                />
              ))}
            </div>
            <LoadMore
              hasMore={Boolean(picks.hasNextPage)}
              loading={picks.isFetchingNextPage}
              onMore={() => picks.fetchNextPage()}
            />
          </>
        )}
      </section>
    </div>
  );
}
