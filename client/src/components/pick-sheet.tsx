import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUpRight, Heart, X } from "lucide-react";
import { Link } from "wouter";
import { PICK_KIND_CREATOR } from "@shared/enums";
import type { Pick } from "@shared/types";
import { Button } from "@/components/ui/button";
import { kindLabel, nameOf, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CategoryTags } from "./category-tags";
import { FindIt, galleryOf } from "./find-it";
import { KindIcon } from "./kind-icon";
import { MemberAvatar } from "./member-avatar";
import { KIND_BG, PickCover } from "./pick-cover";
import { pickHref } from "./pick-card";

/**
 * A pick's details in a panel that slides in from the right, over the page the reader is on
 * (Discover), so they can read more and carry on where they were. Like and Skip act on it and close.
 */
export function PickSheet({
  pick,
  onClose,
  onLike,
  onSkip,
}: {
  pick: Pick | null;
  onClose: () => void;
  onLike?: () => void;
  onSkip?: () => void;
}) {
  const by = pick ? PICK_KIND_CREATOR[pick.kind] : null;
  const cover = pick ? galleryOf(pick)[0] : undefined;
  return (
    <Dialog.Root open={!!pick} onOpenChange={(o) => (o ? undefined : onClose())}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-overlay bg-foreground/40 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          className={cn(
            "fixed inset-y-0 right-0 z-modal flex w-full flex-col border-l border-border bg-paper shadow-2xl sm:w-[min(32rem,100vw)]",
            "data-[state=open]:animate-in data-[state=open]:slide-in-from-right data-[state=open]:duration-300",
          )}
        >
          {pick && by ? (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-border py-2 pl-5 pr-2">
                <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold text-kind-ink", KIND_BG[pick.kind])}>
                  <KindIcon kind={pick.kind} className="h-3.5 w-3.5" strokeWidth={2} />
                  {kindLabel(pick.kind)}
                </span>
                <Dialog.Close
                  aria-label="Close"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground active:scale-95"
                >
                  <X className="h-5 w-5" aria-hidden />
                </Dialog.Close>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-4">
                <PickCover
                  key={cover?.full ?? pick.id}
                  kind={pick.kind}
                  title={pick.title}
                  creator={pick.creator}
                  imageUrl={cover?.full}
                  srcSet={cover?.srcSet}
                  sizes={cover?.srcSet ? "(min-width: 640px) 512px, 100vw" : undefined}
                  alt={cover ? pick.title : undefined}
                  className="aspect-[4/3] w-full rounded-xl"
                  imageFrameClassName="w-full rounded-xl"
                />
                <CategoryTags kind={pick.kind} categories={pick.categories} className="mt-4" />
                <Dialog.Title className="mt-3 break-words font-display text-3xl font-semibold leading-tight tracking-tight">{pick.title}</Dialog.Title>
                {pick.creator ? (
                  <p className="mt-1 text-foreground/80">
                    <span className="text-muted-foreground">{by.label}:</span> {pick.creator}
                  </p>
                ) : null}
                <Dialog.Description asChild>
                  {pick.note ? (
                    <p className="mt-4 whitespace-pre-line break-words border-l-2 border-accent pl-4 font-display text-lg italic leading-snug text-foreground/90">{pick.note}</p>
                  ) : (
                    <p className="sr-only">Details of {pick.title}</p>
                  )}
                </Dialog.Description>
                <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
                  <MemberAvatar member={pick.member} className="h-7 w-7 shrink-0 text-xs" />
                  <span className="font-semibold text-foreground">{nameOf(pick.member)}</span>
                  <span aria-hidden>·</span>
                  <span>{shortDate(pick.date_created)}</span>
                </p>
                <FindIt pick={pick} />
                <Button asChild variant="link" className="mt-3 px-0">
                  <Link href={pickHref(pick.id)}>
                    Open the full page <ArrowUpRight aria-hidden />
                  </Link>
                </Button>
              </div>

              {onLike || onSkip ? (
                <div className="flex gap-2 border-t border-border bg-background/80 p-3">
                  {onSkip ? (
                    <Button variant="outline" className="flex-1 rounded-full" onClick={onSkip}>
                      <X aria-hidden /> Skip
                    </Button>
                  ) : null}
                  {onLike ? (
                    <Button className="flex-1 rounded-full bg-accent text-accent-foreground hover:bg-accent/90" onClick={onLike}>
                      <Heart className="fill-current" aria-hidden /> Like
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
