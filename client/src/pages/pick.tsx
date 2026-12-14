import { useAuth } from "@clerk/react";
import { Check, ExternalLink, Film, Link2, MapPin, Pencil, PenLine, Search, ShoppingCart } from "lucide-react";
import { quickLinkFor, type QuickLink } from "@shared/quick-links";
import { useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import { PICK_KIND_CREATOR, PICK_KIND_LABELS } from "@shared/enums";
import { imageSrc } from "@shared/images";
import type { Pick } from "@shared/types";
import { KindIcon } from "@/components/kind-icon";
import { MemberAvatar } from "@/components/member-avatar";
import { PickCover } from "@/components/pick-cover";
import { CommentsSection, ReactionPanel } from "@/components/pick-social";
import { SimilarPicks } from "@/components/similar-picks";
import { PageNav } from "@/components/page-nav";
import { PickStepper } from "@/components/pick-stepper";
import { RequestRemoval } from "@/components/request-removal";
import { CategoryTags } from "@/components/category-tags";
import { PickDetailSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { nameOf, shortDate } from "@/lib/format";
import { useChanges, useMe, usePick, usePickSocial, useSetMyOne } from "@/lib/queries";
import { viewerCan } from "@/lib/permissions";
import { MyOnePanel, MyOneStatement } from "@/components/my-one";
import { cn } from "@/lib/utils";
import NotFound from "./not-found";

/** The main picture's width: the whole column on a phone, half the page from md up. */
export const COVER_SIZES = "(min-width: 1024px) 480px, (min-width: 768px) 45vw, 100vw";

/**
 * Every picture a pick has: uploads first (each in several widths, so the browser picks one
 * for the screen), else the link's image.
 */
export function galleryOf(pick: Pick): Array<{ key: string; full: string; thumb: string; srcSet?: string }> {
  const uploads = (pick.images ?? []).map((id) => ({
    key: id,
    full: imageSrc(id, 960),
    thumb: imageSrc(id, 160),
    srcSet: [480, 960, 1600].map((w) => `${imageSrc(id, w)} ${w}w`).join(", "),
  }));
  if (uploads.length) return uploads;
  return pick.image_url ? [{ key: "link", full: pick.image_url, thumb: pick.image_url }] : [];
}

export const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

function CopyLinkButton() {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      className="rounded-full"
      onClick={() => {
        const url = window.location.href;
        if (navigator.share) {
          void navigator.share({ url }).catch(() => undefined);
          return;
        }
        void navigator.clipboard?.writeText(url).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? <Check aria-hidden /> : <Link2 aria-hidden />}
      {copied ? "Link copied" : "Share"}
    </Button>
  );
}

/** /p/:id — one pick with everything it carries, and the way out to the original. */
const QUICK_ICONS: Record<QuickLink["id"], typeof Film> = { imdb: Film, maps: MapPin, amazon: ShoppingCart, google: Search };

/** "Find it": the item's own link, then a quick search for its kind (IMDb, Google Maps, Amazon or Google). */
export function FindIt({ pick }: { pick: Pick }) {
  const quick = quickLinkFor(pick);
  if (!pick.link_url && !quick) return null;
  const Icon = quick ? QUICK_ICONS[quick.id] : null;
  return (
    <section aria-labelledby="find-it" className="mt-6 rounded-xl border border-border bg-paper p-4">
      <h2 id="find-it" className="label-caps text-muted-foreground">
        Find it
      </h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {pick.link_url ? (
          <Button asChild className="max-w-full rounded-full">
            <a href={pick.link_url} target="_blank" rel="noopener noreferrer nofollow ugc">
              <ExternalLink aria-hidden /> Open Original
              <span className="min-w-0 max-w-[12rem] truncate font-normal opacity-75">· {hostOf(pick.link_url)}</span>
            </a>
          </Button>
        ) : null}
        {quick && Icon ? (
          <Button asChild variant="outline" className="rounded-full">
            <a href={quick.href} target="_blank" rel="noopener noreferrer nofollow">
              <Icon aria-hidden /> {quick.label}
            </a>
          </Button>
        ) : null}
      </div>
    </section>
  );
}

export default function PickPage() {
  const { id } = useParams<{ id: string }>();
  const pick = usePick(id);
  const { isSignedIn, isLoaded, userId } = useAuth();
  // Only ask who's looking when someone is signed in: the page is public.
  const me = useMe(!!isSignedIn);
  // Likes and comments depend on who's looking; wait until Clerk knows, so a signed-in
  // viewer isn't first shown the signed-out answer — but never for long: public reads
  // must not hang on Clerk.
  const [clerkSlow, setClerkSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setClerkSlow(true), 2500);
    return () => clearTimeout(t);
  }, []);
  const viewer = isLoaded ? (userId ?? null) : clerkSlow ? null : undefined;
  const social = usePickSocial(viewer === undefined ? undefined : id, viewer ?? null);
  const [shown, setShown] = useState(0);
  // Previous / Next keep this page mounted: start each item on its first photo.
  useEffect(() => setShown(0), [id]);
  const setMyOne = useSetMyOne(id);

  if (pick.error instanceof ApiError && pick.error.status === 404) return <NotFound />;

  const p = pick.data;
  const gallery = p ? galleryOf(p) : [];
  const current = gallery[Math.min(shown, Math.max(gallery.length - 1, 0))];
  const can = p ? viewerCan(me.data?.member, p) : null;
  const own = !!can?.owner;
  // Suggestions waiting on this pick: for whoever may review them, and for the person who made them.
  const reviewQueue = useChanges("review", "pending", !!can?.review && !!me.data, id);
  const myPending = useChanges("mine", "pending", !!isSignedIn && !!me.data && !can?.owner, id);
  const waiting = reviewQueue.data?.pages[0]?.total ?? 0;
  const mineWaiting = myPending.data?.pages[0]?.total ?? 0;
  const askedRemoval = !!myPending.data?.pages[0]?.requests.some((r) => r.type === "removal");

  return (
    <div className="container max-w-5xl py-6 sm:py-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <PageNav className="mb-0" />
        {p ? <PickStepper id={p.id} kind={p.kind} className="w-full sm:w-auto" /> : null}
      </div>

      {!p ? (
        pick.isError ? (
          <p className="text-muted-foreground">This didn't load. Try again in a moment.</p>
        ) : (
          <PickDetailSkeleton />
        )
      ) : (
        <article className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-10">
          <div className="min-w-0">
            <PickCover
              key={current?.full ?? p.id}
              kind={p.kind}
              title={p.title}
              creator={p.creator}
              imageUrl={current?.full}
              srcSet={current?.srcSet}
              sizes={current?.srcSet ? COVER_SIZES : undefined}
              priority
              alt={gallery.length ? `${p.title}${gallery.length > 1 ? ` — photo ${shown + 1} of ${gallery.length}` : ""}` : undefined}
              className="aspect-[4/5] w-full rounded-xl sm:aspect-[4/3] md:aspect-[4/5]"
              imageFrameClassName="w-full rounded-xl"
            />
            {gallery.length > 1 ? (
              <ul className="mt-3 flex gap-2" aria-label="Photos">
                {gallery.map((g, i) => (
                  <li key={g.key}>
                    <button
                      type="button"
                      onClick={() => setShown(i)}
                      aria-label={`Show photo ${i + 1}`}
                      aria-pressed={i === shown}
                      className={cn(
                        "block overflow-hidden rounded-md border-2",
                        i === shown ? "border-primary" : "border-transparent opacity-70 hover:opacity-100",
                      )}
                    >
                      <img src={g.thumb} alt="" width={64} height={64} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-16 w-16 object-cover" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <KindIcon kind={p.kind} className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} />
              <Link href={`/kind/${p.kind}`} className="label-caps text-muted-foreground hover:text-foreground">
                {PICK_KIND_LABELS[p.kind].label}
              </Link>
              {p.status === "draft" ? <span className="label-caps rounded-full bg-accent/10 px-2 py-0.5 text-accent">Draft · only you see this</span> : null}
            </div>
            <h1 className="mt-3 break-words font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">{p.title}</h1>
            {p.creator ? (
              <p className="mt-2 text-lg text-foreground/80">
                <span className="text-muted-foreground">{PICK_KIND_CREATOR[p.kind].label}: </span>
                {p.creator}
              </p>
            ) : null}

            <CategoryTags kind={p.kind} categories={p.categories} linked className="mt-4" />
            <MyOneStatement pick={p} />

            {p.note ? (
              <blockquote className="mt-6 whitespace-pre-line border-l-2 border-accent pl-4 font-display text-xl italic leading-snug text-foreground/90">
                {p.note}
              </blockquote>
            ) : null}

            <ReactionPanel pickId={p.id} viewer={viewer ?? null} social={social.data} signedIn={!!isSignedIn} />

            <section aria-labelledby="item-actions" className="mt-6 rounded-xl border border-border bg-paper p-4">
              <h2 id="item-actions" className="label-caps text-muted-foreground">
                {can?.edit ? "Share or edit it" : "Share or improve it"}
              </h2>
              <div className="mt-3 grid auto-cols-fr grid-flow-col gap-2 [&>*]:h-auto [&>*]:min-h-14 [&>*]:w-full [&>*]:flex-col [&>*]:gap-1 [&>*]:whitespace-normal [&>*]:rounded-xl [&>*]:px-2 [&>*]:py-2.5 [&>*]:text-center [&>*]:text-xs sm:[&>*]:text-sm">
              <CopyLinkButton />
              {can?.edit ? (
                <Button asChild variant="outline" className="rounded-full">
                  <Link href={`/picks/${p.id}/edit`}>
                    <Pencil aria-hidden /> Edit
                  </Link>
                </Button>
              ) : can?.suggest ? (
                <Button asChild variant="outline" className="rounded-full">
                  <Link href={`/picks/${p.id}/suggest`}>
                    <PenLine aria-hidden /> Suggest a change
                  </Link>
                </Button>
              ) : null}
              {/* Signed out, it leads to sign-in first. */}
              {can?.requestRemoval && !askedRemoval ? (
                <RequestRemoval pickId={p.id} signedIn={!!isSignedIn} />
              ) : null}
              </div>
            </section>

            {waiting > 0 ? (
              <Link
                href={`/review?pick=${p.id}`}
                className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-accent/40 bg-accent/10 px-4 py-3 text-sm hover:bg-accent/15 active:scale-[0.99]"
              >
                <span>
                  <span className="font-semibold tabular-nums">{waiting}</span> {waiting === 1 ? "request is" : "requests are"} waiting for review
                </span>
                <span className="font-semibold text-accent">Review</span>
              </Link>
            ) : mineWaiting > 0 ? (
              <p className="mt-4 rounded-lg bg-muted/60 px-4 py-3 text-sm text-muted-foreground" role="status">
                {askedRemoval ? "You asked for this to be removed" : "You suggested a change to this"} — it's waiting for review.{" "}
                <Link href="/review?scope=mine" className="font-semibold text-accent underline-offset-4 hover:underline">
                  See your suggestions
                </Link>
              </p>
            ) : null}

            <FindIt pick={p} />

            {own && !pick.isPlaceholderData ? <MyOnePanel pick={p} saving={setMyOne.isPending} onChange={(slots) => setMyOne.mutateAsync(slots)} /> : null}

            <dl className="mt-10 grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-3 border-t border-border pt-6 text-sm">
              <dt className="label-caps self-center whitespace-nowrap text-muted-foreground">Shared by</dt>
              <dd>
                <Link href={`/u/${p.member.username}`} className="inline-flex min-w-0 items-center gap-2 rounded-full pr-2 hover:text-accent">
                  <MemberAvatar member={p.member} className="h-7 w-7 text-xs" />
                  <span className="truncate font-medium">{nameOf(p.member)}</span>
                </Link>
              </dd>
              <dt className="label-caps self-center whitespace-nowrap text-muted-foreground">Shared on</dt>
              <dd>
                <time dateTime={p.date_created} className="tabular-nums">
                  {shortDate(p.date_created)}
                </time>
              </dd>
              {p.date_updated ? (
                <>
                  <dt className="label-caps self-center whitespace-nowrap text-muted-foreground">Edited on</dt>
                  <dd>
                    <time dateTime={p.date_updated} className="tabular-nums">
                      {shortDate(p.date_updated)}
                    </time>
                  </dd>
                </>
              ) : null}
              {p.link_url ? (
                <>
                  <dt className="label-caps self-center whitespace-nowrap text-muted-foreground">Source</dt>
                  <dd className="min-w-0">
                    <a
                      href={p.link_url}
                      target="_blank"
                      rel="noopener noreferrer nofollow ugc"
                      className="block truncate underline-offset-4 hover:underline"
                    >
                      {p.link_url}
                    </a>
                  </dd>
                </>
              ) : null}
            </dl>
          </div>
        </article>
      )}
      {p ? <CommentsSection pickId={p.id} viewer={viewer ?? null} social={social.data} signedIn={!!isSignedIn} failed={social.isError} /> : null}
      {p && p.status === "published" ? <SimilarPicks pickId={p.id} /> : null}
    </div>
  );
}
