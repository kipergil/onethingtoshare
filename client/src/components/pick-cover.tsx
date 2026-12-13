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
  supermarket_product: "bg-kind-grocery",
  clothing: "bg-kind-clothing",
  recipe: "bg-kind-recipe",
  electronics: "bg-kind-electronics",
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
  alt,
  plain = false,
  onError,
}: {
  kind: PickKind;
  title: string;
  creator?: string | null;
  imageUrl?: string | null;
  className?: string;
  /** Text for the image when it carries meaning (the details page); covers on cards are decorative. */
  alt?: string;
  /** Without a picture, show only the kind's colour and icon — for cards, which print the title below. */
  plain?: boolean;
  /** Told when the picture fails to load, so a card can drop its cover area instead. */
  onError?: () => void;
}) {
  const [failed, setFailed] = useState(false);
  if (imageUrl && !failed) {
    // The whole picture always shows, whatever its shape: it sits on a blurred, cropped
    // copy of itself instead of being cut to fit the frame.
    return (
      <div className={cn("relative overflow-hidden bg-muted", className)}>
        <img
          src={imageUrl}
          alt=""
          aria-hidden
          loading="lazy"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl"
        />
        <img
          src={imageUrl}
          alt={alt ?? ""}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => {
            setFailed(true);
            onError?.();
          }}
          className="relative h-full w-full object-contain"
        />
      </div>
    );
  }
  if (plain) {
    return (
      <div className={cn("relative flex items-center justify-center overflow-hidden text-kind-ink", KIND_BG[kind], className)} aria-hidden>
        <KindIcon kind={kind} className="h-12 w-12 text-kind-ink/80" strokeWidth={1} />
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
