import { useState } from "react";
import type { PickKind } from "@shared/enums";
import { cn } from "@/lib/utils";
import { KindIcon } from "./kind-icon";

/** Static class names per kind so Tailwind can see them. */
export const KIND_BG: Record<PickKind, string> = {
  movie: "bg-kind-movie",
  series: "bg-kind-series",
  book: "bg-kind-book",
  music: "bg-kind-music",
  podcast: "bg-kind-podcast",
  place: "bg-kind-place",
  service: "bg-kind-service",
  activity: "bg-kind-activity",
  supermarket_product: "bg-kind-grocery",
  other: "bg-kind-other",
};

/**
 * A cover: the member's image when they gave one, otherwise a typographic cover in
 * the kind's colour — like a book jacket with the title set in capitals.
 */
export function PickCover({
  kind,
  title,
  creator,
  imageUrl,
  className,
}: {
  kind: PickKind;
  title: string;
  creator?: string | null;
  imageUrl?: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (imageUrl && !failed) {
    return (
      <div className={cn("relative overflow-hidden bg-muted", className)}>
        <img
          src={imageUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }
  return (
    <div
      className={cn(
        "relative flex flex-col items-center justify-between overflow-hidden p-3 text-center text-kind-ink",
        KIND_BG[kind],
        className,
      )}
      aria-hidden
    >
      <span className="mt-2 line-clamp-3 font-display text-[clamp(0.8rem,2.2vw,1.15rem)] font-medium uppercase leading-tight tracking-[0.14em]">
        {title}
      </span>
      {creator ? (
        <span className="line-clamp-2 font-display text-[0.6rem] uppercase tracking-[0.2em] text-kind-ink/80">{creator}</span>
      ) : null}
      <KindIcon kind={kind} className="mb-1 h-5 w-5 text-kind-ink/70" strokeWidth={1.25} />
      <span className="pointer-events-none absolute inset-x-3 bottom-9 h-px bg-kind-ink/25" />
    </div>
  );
}
