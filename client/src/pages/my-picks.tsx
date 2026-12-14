import { Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { FILTER_KIND_ORDER, isPickKind, type PickKind, type PickStatus } from "@shared/enums";
import type { Pick } from "@shared/types";
import { EmptyState } from "@/components/empty-state";
import { LoadMore } from "@/components/load-more";
import { PICK_GRID, PickCard } from "@/components/pick-card";
import { PageNav } from "@/components/page-nav";
import { PickListSkeleton } from "@/components/skeletons";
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
import { Input } from "@/components/ui/input";
import { kindPlural } from "@/lib/format";
import { useDeletePick, useMyPicks } from "@/lib/queries";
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

const STATUS_CHOICES: Array<{ value: PickStatus | ""; label: string }> = [
  { value: "", label: "All" },
  { value: "published", label: "Published" },
  { value: "draft", label: "Drafts" },
];

/** Waits until typing pauses before passing the value on. */
function useSettled(value: string, ms = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

/** /me — the member's own items as one list, narrowed by type, status and words. */
export default function MyPicksPage() {
  const [kind, setKind] = useState<PickKind | "">("");
  const [status, setStatus] = useState<PickStatus | "">("");
  const [words, setWords] = useState("");
  const q = useSettled(words);
  const picks = useMyPicks({ kind: kind || undefined, status: status || undefined, q });
  const pages = picks.data?.pages ?? [];
  const list = pages.flatMap((p) => p.picks);
  const total = pages[0]?.total ?? 0;
  // Type counts cover all their items (whatever the filters), so the menu shows where they have things.
  const [counts, setCounts] = useState<Partial<Record<PickKind, number>>>({});
  const firstCounts = pages[0]?.counts;
  useEffect(() => {
    if (firstCounts && Object.keys(firstCounts).length) setCounts(firstCounts);
  }, [firstCounts]);
  const filtered = Boolean(kind || status || q.trim());
  const clear = () => {
    setKind("");
    setStatus("");
    setWords("");
  };

  return (
    <div className="container py-10 sm:py-14">
      <PageNav />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps text-muted-foreground">Your picks</p>
          <h1 className="mt-2 font-display text-5xl font-semibold tracking-tight sm:text-6xl">My picks</h1>
        </div>
        <Button asChild size="sm" className="rounded-full">
          <Link href={kind ? `/new?kind=${kind}` : "/new"}>
            <Plus aria-hidden /> Share something
          </Link>
        </Button>
      </div>

      <section aria-label="Filter your picks" className="mt-8 flex flex-col gap-3 rounded-xl border border-border bg-paper p-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={words}
            onChange={(e) => setWords(e.target.value)}
            placeholder="Search your picks"
            aria-label="Search your picks"
            maxLength={80}
            className="rounded-full pl-9 pr-9"
          />
          {words ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setWords("")}
              className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted active:bg-muted"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Type"
            value={kind}
            onChange={(e) => setKind(isPickKind(e.target.value) ? e.target.value : "")}
            className="h-10 rounded-full border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">All types</option>
            {FILTER_KIND_ORDER.map((k) => (
              <option key={k} value={k}>
                {kindPlural(k)}
                {counts[k] ? ` (${counts[k]})` : ""}
              </option>
            ))}
          </select>
          <div role="radiogroup" aria-label="Status" className="inline-flex rounded-full border border-input p-0.5">
            {STATUS_CHOICES.map((c) => (
              <button
                key={c.value || "all"}
                type="button"
                role="radio"
                aria-checked={status === c.value}
                onClick={() => setStatus(c.value)}
                className={
                  status === c.value
                    ? "h-8 rounded-full bg-foreground px-3 text-sm font-medium text-background"
                    : "h-8 rounded-full px-3 text-sm text-muted-foreground hover:text-foreground active:bg-muted"
                }
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="mt-4 flex min-h-6 flex-wrap items-center gap-3 text-sm text-muted-foreground" aria-live="polite">
        {picks.isLoading ? null : (
          <span className="tabular-nums">
            {total.toLocaleString("en-GB")} {total === 1 ? "item" : "items"}
            {filtered ? " match" : ""}
          </span>
        )}
        {filtered ? (
          <button type="button" onClick={clear} className="font-medium text-accent underline-offset-4 hover:underline">
            Clear filters
          </button>
        ) : null}
      </div>

      <section className="mt-4" aria-label="Your items">
        {picks.isLoading ? (
          <PickListSkeleton count={2} />
        ) : !list.length ? (
          filtered ? (
            <EmptyState title="Nothing matches">Try other words or another type, or clear the filters.</EmptyState>
          ) : (
            <EmptyState title="You haven't shared anything yet">Tap “Share something” and tell people about your one thing.</EmptyState>
          )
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
                      <Button asChild variant="ghost" size="icon" className="h-8 w-8" aria-label={`Edit ${p.title}`}>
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
            <LoadMore hasMore={Boolean(picks.hasNextPage)} loading={picks.isFetchingNextPage} onMore={() => picks.fetchNextPage()} />
          </>
        )}
      </section>
    </div>
  );
}
