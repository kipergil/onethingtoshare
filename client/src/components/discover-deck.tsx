import { AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, type PanInfo } from "framer-motion";
import { ArrowUpRight, ChevronLeft, ChevronRight, Heart, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { PICK_KIND_CREATOR } from "@shared/enums";
import type { Pick } from "@shared/types";
import { addSkip, removeSkip, swipeDecision, type SwipeAction } from "@/lib/discover";
import { kindLabel, nameOf } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CategoryTags } from "./category-tags";
import { KindIcon } from "./kind-icon";
import { MemberAvatar } from "./member-avatar";
import { MyOneBadge } from "./my-one";
import { coverOf, pickHref } from "./pick-card";
import { KIND_BG, PickCover } from "./pick-cover";
import { PickSheet } from "./pick-sheet";

interface Decision {
  pick: Pick;
  action: SwipeAction;
}

/**
 * Discover mode: one pick at a time. Drag or flick it right (or press →, or the heart) to
 * like it; left (←, or ✕) to skip. Undo takes back the last one. Likes go to the server;
 * skips are handed back through onSkipsChange for the page to keep on this device.
 */
export function DiscoverDeck({
  picks,
  skips,
  onSkipsChange,
  onLike,
  onUnlike,
  empty,
}: {
  picks: Pick[];
  skips: readonly string[];
  onSkipsChange: (next: string[]) => void;
  onLike: (id: string) => Promise<unknown>;
  onUnlike: (id: string) => Promise<unknown>;
  /** Shown once every pick is decided. */
  empty: React.ReactNode;
}) {
  const [history, setHistory] = useState<Decision[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<SwipeAction>("skip");
  // The pick whose details are open in the side panel.
  const [details, setDetails] = useState<Pick | null>(null);

  const decided = useMemo(() => new Set(history.map((h) => h.pick.id)), [history]);
  const skipped = useMemo(() => new Set(skips), [skips]);
  const queue = useMemo(() => picks.filter((p) => !decided.has(p.id) && !skipped.has(p.id)), [picks, decided, skipped]);
  const current = queue[0];
  const next = queue[1];
  const after = queue[2];

  const decide = useCallback(
    (action: SwipeAction) => {
      if (!current) return;
      const pick = current;
      setError(null);
      setLastAction(action);
      setHistory((h) => [...h, { pick, action }]);
      if (action === "skip") {
        onSkipsChange(addSkip(skips, pick.id));
        return;
      }
      onLike(pick.id).catch(() => {
        // Put the card back where it was so the like isn't silently lost.
        setHistory((h) => h.filter((d) => d.pick.id !== pick.id));
        setError(`Couldn't like “${pick.title}”. Try again.`);
      });
    },
    [current, onLike, onSkipsChange, skips],
  );

  const undo = useCallback(() => {
    const last = history[history.length - 1];
    if (!last) return;
    setError(null);
    setHistory((h) => h.slice(0, -1));
    if (last.action === "skip") onSkipsChange(removeSkip(skips, last.pick.id));
    else
      onUnlike(last.pick.id).catch(() => {
        setError(`Couldn't take back the like on “${last.pick.title}”. It's in your favorites.`);
      });
  }, [history, onSkipsChange, onUnlike, skips]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (details || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === "ArrowRight") decide("like");
      else if (e.key === "ArrowLeft") decide("skip");
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide, details]);

  const last = history[history.length - 1];
  const likedCount = history.filter((h) => h.action === "like").length;

  return (
    <div className="mx-auto w-full max-w-md">
      <div className="relative">
        {current ? (
          <>
            {/* The next cards fan out behind the top one, so it's plain there are more to go. */}
            <div className="grid [&>*]:col-start-1 [&>*]:row-start-1">
              {after ? <DeckCard key={`under2-${after.id}`} pick={after} depth={2} /> : null}
              {next ? <DeckCard key={`under-${next.id}`} pick={next} depth={1} /> : null}
              <AnimatePresence initial={false} custom={lastAction}>
                <SwipeCard key={current.id} pick={current} onDecide={decide} onDetails={() => setDetails(current)} />
              </AnimatePresence>
            </div>
            {/* Arrows beside the card do what a swipe does: left skips, right likes. */}
            <SideArrow side="left" onClick={() => decide("skip")} />
            <SideArrow side="right" onClick={() => decide("like")} />
          </>
        ) : (
          empty
        )}
      </div>
      <PickSheet
        pick={details}
        onClose={() => setDetails(null)}
        onSkip={details && details.id === current?.id ? () => (setDetails(null), decide("skip")) : undefined}
        onLike={details && details.id === current?.id ? () => (setDetails(null), decide("like")) : undefined}
      />

      {/* On phones the buttons stay pinned to the bottom of the screen while the deck is in view. */}
      <div className="sticky bottom-3 z-sticky mx-auto mt-4 flex w-fit items-center justify-center gap-5 rounded-full bg-background/85 px-3 py-2 backdrop-blur sm:static sm:mt-5 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <button
          type="button"
          onClick={() => decide("skip")}
          disabled={!current}
          aria-label="Skip"
          className="grid h-16 w-16 place-items-center rounded-full border-2 border-border bg-card text-foreground shadow-sm transition-transform hover:border-foreground/40 active:scale-90 disabled:opacity-40"
        >
          <X className="h-7 w-7" strokeWidth={2.5} aria-hidden />
        </button>
        <button
          type="button"
          onClick={undo}
          disabled={!last}
          aria-label={last ? `Undo ${last.action} on ${last.pick.title}` : "Undo"}
          className="grid h-11 w-11 place-items-center rounded-full border border-border bg-card text-muted-foreground shadow-sm transition-transform hover:text-foreground active:scale-90 disabled:opacity-40"
        >
          <RotateCcw className="h-5 w-5" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => decide("like")}
          disabled={!current}
          aria-label="Like"
          className="grid h-16 w-16 place-items-center rounded-full bg-accent text-accent-foreground shadow-md transition-transform hover:bg-accent/90 active:scale-90 disabled:opacity-40"
        >
          <Heart className="h-7 w-7 fill-current" aria-hidden />
        </button>
      </div>

      <p className="mt-3 text-center text-xs text-muted-foreground" aria-live="polite">
        {error ? (
          <span className="font-medium text-destructive">{error}</span>
        ) : (
          <>
            <span className="tabular-nums">{queue.length}</span> left
            {likedCount ? (
              <>
                {" · "}
                <Link href="/favorites" className="font-medium text-accent underline-offset-4 hover:underline">
                  <span className="tabular-nums">{likedCount}</span> liked
                </Link>
              </>
            ) : null}
            <span className="hidden sm:inline"> · ← skip · → like</span>
          </>
        )}
      </p>
    </div>
  );
}

const exitVariants = {
  exit: (action: SwipeAction) => ({
    x: action === "like" ? 520 : -520,
    rotate: action === "like" ? 18 : -18,
    opacity: 0,
    transition: { duration: 0.3, ease: [0.2, 0, 0, 1] },
  }),
};

function SideArrow({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === "left" ? "Skip (swipe left)" : "Like (swipe right)"}
      title={side === "left" ? "Skip · ←" : "Like · →"}
      className={cn(
        "absolute top-1/2 z-sticky hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full border border-border bg-card/95 text-foreground shadow-md backdrop-blur transition-transform hover:border-foreground/40 active:scale-90 sm:grid",
        side === "left" ? "-left-16" : "-right-16",
      )}
    >
      <Icon className="h-6 w-6" aria-hidden />
    </button>
  );
}

/** The top card: draggable sideways, tilting as it goes, with LIKE / SKIP showing through. */
function SwipeCard({ pick, onDecide, onDetails }: { pick: Pick; onDecide: (a: SwipeAction) => void; onDetails: () => void }) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 240], [-12, 12]);
  const likeOpacity = useTransform(x, [24, 110], [0, 1]);
  const skipOpacity = useTransform(x, [-110, -24], [1, 0]);
  const onDragEnd = (_: unknown, info: PanInfo) => {
    const d = swipeDecision(info.offset.x, info.velocity.x);
    if (d) onDecide(d);
  };
  return (
    <motion.div
      className="relative z-raised cursor-grab touch-pan-y select-none active:cursor-grabbing"
      style={{ x, rotate: reduce ? 0 : rotate }}
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.9}
      onDragEnd={onDragEnd}
      variants={reduce ? { exit: { opacity: 0, transition: { duration: 0 } } } : exitVariants}
      exit="exit"
      data-testid="discover-card"
    >
      <DeckCard pick={pick} onDetails={onDetails} />
      <motion.span
        style={{ opacity: likeOpacity }}
        className="label-caps pointer-events-none absolute left-4 top-4 -rotate-12 rounded-md border-2 border-accent bg-background/80 px-2.5 py-1 text-lg text-accent"
        aria-hidden
      >
        Like
      </motion.span>
      <motion.span
        style={{ opacity: skipOpacity }}
        className="label-caps pointer-events-none absolute right-4 top-4 rotate-12 rounded-md border-2 border-foreground/60 bg-background/80 px-2.5 py-1 text-lg text-foreground"
        aria-hidden
      >
        Skip
      </motion.span>
    </motion.div>
  );
}

/** A pick's face in the deck: the whole picture, then kind, tags, title, maker, note and who. */
function DeckCard({ pick, depth = 0, onDetails }: { pick: Pick; depth?: 0 | 1 | 2; onDetails?: () => void }) {
  const by = PICK_KIND_CREATOR[pick.kind];
  const under = depth > 0;
  return (
    <article
      aria-hidden={under || undefined}
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl bg-card text-card-foreground shadow-lg",
        depth === 1 && "pointer-events-none translate-x-3 translate-y-2 rotate-2 scale-[0.96] opacity-80 shadow-md",
        depth === 2 && "pointer-events-none translate-x-6 translate-y-4 rotate-[4deg] scale-[0.92] opacity-60 shadow-sm",
      )}
    >
      <div className="relative">
        <PickCover
          kind={pick.kind}
          title={pick.title}
          creator={pick.creator}
          imageUrl={coverOf(pick, 720)}
          className="pointer-events-none aspect-[3/2] max-h-[28dvh] w-full sm:aspect-[4/3] sm:max-h-none"
          plain
        />
        <MyOneBadge pick={pick} className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)]" />
      </div>
      <div className="flex flex-col p-4">
        {/* One line on wider screens: tags that don't fit fade out at the edge. */}
        <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap sm:overflow-hidden sm:[mask-image:linear-gradient(to_right,black_85%,transparent)] sm:[&>*]:shrink-0 sm:[&_li]:shrink-0 [&_li]:whitespace-nowrap">
          <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold text-kind-ink", KIND_BG[pick.kind])}>
            <KindIcon kind={pick.kind} className="h-3.5 w-3.5" strokeWidth={2} />
            {kindLabel(pick.kind)}
          </span>
          <CategoryTags kind={pick.kind} categories={pick.categories} max={3} className="contents" linked={false} />
        </div>
        <h2 className="mt-2.5 line-clamp-2 break-words font-display text-2xl font-semibold leading-tight tracking-tight">{pick.title}</h2>
        {pick.creator ? (
          <p className="mt-0.5 truncate text-sm text-foreground/75">
            <span className="text-muted-foreground">{by.label}:</span> {pick.creator}
          </p>
        ) : null}
        {pick.note ? <p className="mt-2 line-clamp-2 whitespace-pre-line sm:line-clamp-3 break-words text-sm text-foreground/90">{pick.note}</p> : null}
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-border/70 pt-3">
          <span className="inline-flex min-w-0 items-center gap-2">
            <MemberAvatar member={pick.member} className="h-7 w-7 shrink-0 text-xs" />
            <span className="truncate text-sm font-semibold">{nameOf(pick.member)}</span>
          </span>
          {under ? null : (
            <Link
              href={pickHref(pick.id)}
              onPointerDownCapture={(e) => e.stopPropagation()}
              onClick={(e) => {
                // A plain click opens the details beside the deck; a new tab still gets the page.
                if (!onDetails || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                onDetails();
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-sm font-semibold text-accent hover:bg-accent/10 active:scale-[0.97]"
            >
              Details <ArrowUpRight className="h-4 w-4" aria-hidden />
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
