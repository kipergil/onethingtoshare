import { useState } from "react";
import { Link } from "wouter";
import { PICK_KIND_CREATOR, PICK_KIND_LABELS } from "@shared/enums";
import type { Pick } from "@shared/types";
import { KindIcon } from "@/components/kind-icon";
import { coverOf } from "@/components/pick-card";
import { Skeleton } from "@/components/ui/skeleton";
import { nameOf } from "@/lib/format";
import { useSimilar } from "@/lib/queries";

/** A compact row: a small picture (or the kind's icon), then title, maker and who shared it. */
function SimilarItem({ pick }: { pick: Pick }) {
  const cover = coverOf(pick, 160);
  const [broken, setBroken] = useState(false);
  return (
    <li className="relative flex min-w-0 items-center gap-3 rounded-lg border border-border bg-paper p-2.5 transition-shadow hover:shadow-md">
      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
        {cover && !broken ? (
          <img src={cover} alt="" loading="lazy" className="h-full w-full object-contain" onError={() => setBroken(true)} />
        ) : (
          <KindIcon kind={pick.kind} className="h-6 w-6 text-muted-foreground" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="label-caps truncate text-muted-foreground">{PICK_KIND_LABELS[pick.kind].label}</p>
        <h3 className="mt-0.5 line-clamp-2 font-medium leading-snug">
          <Link href={`/p/${pick.id}`} className="after:absolute after:inset-0 after:rounded-lg hover:text-accent">
            {pick.title}
          </Link>
        </h3>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {pick.creator ? `${PICK_KIND_CREATOR[pick.kind].label}: ${pick.creator} · ` : ""}
          {nameOf(pick.member)}
        </p>
      </div>
    </li>
  );
}

/** "More like this" under an item: up to five similar picks to carry on browsing. */
export function SimilarPicks({ pickId }: { pickId: string }) {
  const similar = useSimilar(pickId);
  if (similar.isError || (similar.data && similar.data.picks.length === 0)) return null;
  return (
    <section aria-labelledby="similar-title" className="mt-14 border-t border-foreground/25 pt-8">
      <h2 id="similar-title" className="font-display text-2xl font-semibold tracking-tight">
        More like this
      </h2>
      {similar.isPending ? (
        <div className="mt-4 grid gap-2 sm:grid-cols-2" aria-busy>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-[5.25rem] rounded-lg" />
          ))}
        </div>
      ) : (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {similar.data.picks.map((p) => (
            <SimilarItem key={p.id} pick={p} />
          ))}
        </ul>
      )}
    </section>
  );
}
