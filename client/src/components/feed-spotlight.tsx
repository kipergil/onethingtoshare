import { Heart, MessageCircle } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { Link } from "wouter";
import type { CollectionSummary, SectionItem } from "@shared/types";
import { KindIcon } from "@/components/kind-icon";
import { KIND_BG } from "@/components/pick-cover";
import { coverOf, pickHref } from "@/components/pick-card";
import { Skeleton } from "@/components/ui/skeleton";
import { kindLabel, timeAgo } from "@/lib/format";
import { useCollections, useFeedSections } from "@/lib/queries";
import { cn } from "@/lib/utils";

type Tab = "trending" | "fresh" | "collections";

const TABS: ReadonlyArray<{ id: Tab; label: string; hint: string }> = [
  {
    id: "trending",
    label: "Trending",
    hint: "Most liked and talked about in the last 7 days",
  },
  { id: "fresh", label: "New", hint: "Just shared" },
  {
    id: "collections",
    label: "Collections",
    hint: "The newest ready-made lists",
  },
];

/** The newest collections that have picks in them, newest first. */
export function latestCollections(
  list: CollectionSummary[],
  limit = 6,
): CollectionSummary[] {
  return list
    .filter((c) => c.count > 0)
    .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))
    .slice(0, limit);
}

function Thumb({ item }: { item: SectionItem }) {
  const { pick } = item;
  const cover = coverOf(pick, 160);
  const [broken, setBroken] = useState(false);
  return (
    <div
      className={cn(
        "flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[0.9rem]",
        KIND_BG[pick.kind],
      )}
    >
      {cover && !broken ? (
        <img
          src={cover}
          alt=""
          width={56}
          height={56}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full bg-paper object-cover"
          onError={() => setBroken(true)}
        />
      ) : (
        <KindIcon
          kind={pick.kind}
          className="h-6 w-6 text-kind-ink/80"
          strokeWidth={1.25}
        />
      )}
    </div>
  );
}

function Row({
  item,
  rank,
  tab,
}: {
  item: SectionItem;
  rank: number;
  tab: Tab;
}) {
  const { pick } = item;
  return (
    <li className="relative flex min-w-0 items-center gap-3 rounded-[1rem] p-1.5 transition-colors hover:bg-muted/60">
      {tab === "fresh" ? null : (
        <span
          className="w-5 shrink-0 text-center font-display text-xl font-semibold tabular-nums text-muted-foreground"
          aria-hidden
        >
          {rank}
        </span>
      )}
      <Thumb item={item} />
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 break-words font-display text-[1.05rem] font-semibold leading-snug">
          <Link
            href={pickHref(pick.id)}
            className="after:absolute after:inset-0 after:rounded-[1rem]"
          >
            {pick.title}
          </Link>
        </h3>
        <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
          <span>{kindLabel(pick.kind)}</span>
          {tab === "fresh" ? (
            <>
              <span aria-hidden>·</span>
              <span>{timeAgo(pick.date_created)}</span>
            </>
          ) : null}
          {tab !== "fresh" && item.likes > 0 ? (
            <>
              <span aria-hidden>·</span>
              <span
                className="inline-flex items-center gap-0.5 font-semibold text-accent"
                aria-label={`${item.likes} likes`}
              >
                <Heart className="h-3 w-3 fill-current" aria-hidden />
                {item.likes}
              </span>
            </>
          ) : null}
          {tab === "trending" && item.comments > 0 ? (
            <>
              <span aria-hidden>·</span>
              <span
                className="inline-flex items-center gap-0.5"
                aria-label={`${item.comments} comments`}
              >
                <MessageCircle className="h-3 w-3" aria-hidden />
                {item.comments}
              </span>
            </>
          ) : null}
        </p>
      </div>
    </li>
  );
}

function CollectionRow({ c }: { c: CollectionSummary }) {
  return (
    <li className="relative flex min-w-0 items-center gap-3 rounded-[1rem] p-1.5 transition-colors hover:bg-muted/60">
      <div
        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[0.9rem] bg-muted text-2xl"
        aria-hidden
      >
        {c.emoji ?? "📚"}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 break-words font-display text-[1.05rem] font-semibold leading-snug">
          <Link
            href={`/collections/${c.slug}`}
            className="after:absolute after:inset-0 after:rounded-[1rem]"
          >
            {c.title}
          </Link>
        </h3>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {c.count} {c.count === 1 ? "pick" : "picks"}
        </p>
      </div>
    </li>
  );
}

/**
 * Above the feed: one card with short lists (trending this week, what was just shared, the newest
 * collections) behind tabs, so a phone still sees the feed right under it.
 */
export function FeedSpotlight() {
  const sections = useFeedSections();
  const collections = useCollections();
  const [chosen, setChosen] = useState<Tab>("trending");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  if (sections.isError) return null;
  const data = sections.data;
  const latest = latestCollections(collections.data?.collections ?? []);
  const listOf = (t: Tab): SectionItem[] =>
    t === "collections" ? [] : (data?.[t] ?? []);
  const has = (t: Tab) =>
    t === "collections" ? latest.length > 0 : listOf(t).length > 0;
  const tabs = data ? TABS.filter((t) => has(t.id)) : TABS;
  if (data && tabs.length === 0) return null;
  const tab = tabs.some((t) => t.id === chosen) ? chosen : tabs[0].id;
  const current = TABS.find((t) => t.id === tab)!;

  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + tabs.length) % tabs.length;
    setChosen(tabs[next].id);
    tabRefs.current[next]?.focus();
  };

  return (
    <section
      aria-labelledby="spotlight-title"
      className="mt-8 rounded-[1.25rem] border border-border bg-paper p-4 shadow-sm sm:p-5"
    >
      <h2 id="spotlight-title" className="type-section-title">
        This week on Oburpedia
      </h2>
      <div
        role="tablist"
        aria-label="Spotlight"
        className="mt-3 grid grid-flow-col auto-cols-fr gap-1 rounded-full bg-muted p-1"
      >
        {tabs.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            id={`spotlight-tab-${t.id}`}
            role="tab"
            type="button"
            aria-selected={t.id === tab}
            aria-controls="spotlight-panel"
            tabIndex={t.id === tab ? 0 : -1}
            onClick={() => setChosen(t.id)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn(
              "h-9 rounded-full px-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              t.id === tab
                ? "bg-paper text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div
        id="spotlight-panel"
        role="tabpanel"
        aria-labelledby={`spotlight-tab-${tab}`}
        className="mt-3"
      >
        <p className="px-1.5 text-xs text-muted-foreground">{current.hint}</p>
        {data && tab === "collections" ? (
          <ol className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {latest.map((c) => (
              <CollectionRow key={c.slug} c={c} />
            ))}
          </ol>
        ) : data ? (
          <ol className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {listOf(tab).map((item, i) => (
              <Row key={item.pick.id} item={item} rank={i + 1} tab={tab} />
            ))}
          </ol>
        ) : (
          <div className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2" aria-busy>
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-[4.25rem] rounded-[1rem]" />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
