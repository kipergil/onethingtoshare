import { PICK_GRID } from "@/components/pick-card";
import { Skeleton } from "@/components/ui/skeleton";

/** Shaped like PickCard: a wide cover, the kind and tags, title, maker, three lines of note, footer. */
export function PickCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl bg-card shadow-sm" aria-hidden>
      <Skeleton className="aspect-[3/2] w-full rounded-none" />
      <div className="p-4">
        <div className="flex gap-1.5">
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="h-5 w-14 rounded-full" />
        </div>
        <Skeleton className="mt-3 h-6 w-3/4" />
        <Skeleton className="mt-1.5 h-3.5 w-1/3" />
        <Skeleton className="mt-3 h-3 w-full" />
        <Skeleton className="mt-1.5 h-3 w-11/12" />
        <Skeleton className="mt-1.5 h-3 w-2/3" />
        <div className="mt-4 flex items-center gap-2 border-t border-border/70 pt-3">
          <Skeleton className="h-8 w-8 rounded-full" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
    </div>
  );
}

/** Shaped like the pick page: a wide photo, the label, a big title, the maker, a few lines, a button. */
export function PickDetailSkeleton() {
  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" role="status" aria-label="Loading">
      <Skeleton className="aspect-[4/5] w-full rounded-xl sm:aspect-[4/3] md:aspect-[4/5]" />
      <div>
        <Skeleton className="h-3 w-24" />
        <Skeleton className="mt-4 h-12 w-4/5" />
        <Skeleton className="mt-3 h-5 w-1/3" />
        <Skeleton className="mt-6 h-4 w-full" />
        <Skeleton className="mt-2 h-4 w-11/12" />
        <Skeleton className="mt-2 h-4 w-2/3" />
        <Skeleton className="mt-8 h-11 w-44 rounded-full" />
      </div>
    </div>
  );
}

export function PickListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className={PICK_GRID} role="status" aria-label="Loading picks">
      {Array.from({ length: count }, (_, i) => (
        <PickCardSkeleton key={i} />
      ))}
    </div>
  );
}

export function ProfileHeaderSkeleton() {
  return (
    <div className="flex flex-col gap-6 sm:flex-row sm:items-end" role="status" aria-label="Loading profile">
      <Skeleton className="arch aspect-[4/5] w-40 sm:w-56" />
      <div className="flex-1 space-y-3">
        <Skeleton className="h-14 w-2/3" />
        <Skeleton className="h-14 w-1/2" />
        <Skeleton className="h-5 w-40" />
      </div>
    </div>
  );
}

export function SlotGridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" role="status" aria-label="Loading your picks">
      {Array.from({ length: 9 }, (_, i) => (
        <Skeleton key={i} className="h-28 rounded-lg" />
      ))}
    </div>
  );
}

export function FormSkeleton() {
  return (
    <div className="space-y-5" role="status" aria-label="Loading">
      <Skeleton className="h-24 w-full rounded-lg" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}
