import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { isCategoryOf } from "@shared/categories";
import type { Cover } from "@shared/covers";
import { isPickKind, type PickKind } from "@shared/enums";
import type { PickCreateInput } from "@shared/schemas";
import { shareParamsFromSearch, type ShareDraft } from "@shared/share";
import { PAGE_BODY, PageHeader } from "@/components/page-header";
import { PageNav, useGoBack } from "@/components/page-nav";
import { PickForm, valuesFrom, type PickFormValues } from "@/components/pick-form";
import { QuickCapture } from "@/components/quick-capture";
import { FormSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { useCreatePick, useFindCover, useLinkPreview, useMe, useShareDraft, useUploadImage } from "@/lib/queries";
import { cn } from "@/lib/utils";

/** A draft from a forwarded message or image, as form values. Empty fields stay empty for the member. */
export function valuesFromDraft(draft: ShareDraft): PickFormValues {
  return valuesFrom({
    kind: draft.kind ?? undefined,
    title: draft.title ?? undefined,
    creator: draft.creator,
    note: draft.note,
    link_url: draft.link_url,
    image_url: draft.image_url,
    images: draft.images,
    categories: draft.categories,
  });
}

/**
 * Where the member started: /new?kind=movie&category=drama (from a kind's feed) preselects
 * the kind and that tag. Unknown values are ignored.
 */
export function startFromSearch(search: string): { kind?: PickKind; category?: string } {
  const params = new URLSearchParams(search);
  const kind = params.get("kind");
  if (!isPickKind(kind)) return {};
  const category = params.get("category");
  return category && isCategoryOf(kind, category) ? { kind, category } : { kind };
}

/** The starting form: the kind and tag the member came from, if any. */
export function startingValues(start: { kind?: PickKind; category?: string }): PickFormValues {
  return { ...valuesFrom(undefined, { kind: start.kind }), categories: start.category ? [start.category] : [] };
}

/** A draft merged with where the member started: their category is kept when the draft lands on the same kind. */
export function draftWithStart(draft: ShareDraft, start: { kind?: PickKind; category?: string }): PickFormValues {
  const values = valuesFromDraft(draft);
  if (start.category && values.kind === start.kind && !values.categories.includes(start.category)) {
    values.categories = [start.category, ...values.categories].slice(0, 5);
  }
  return values;
}

const draftSource = (draft: ShareDraft) =>
  (draft.sources.includes("image") ? "your image" : draft.link_url && !draft.sources.includes("ai") ? "the link" : "your message") +
  (draft.sources.includes("web") ? " (we found its page on the web — check the link)" : "");

/**
 * /new — and /share, where a phone's share sheet, an Apple Shortcut or a bookmarklet
 * lands with ?text=&url=&title=. The quick way (paste, clipboard, image) comes first; the
 * full form shows once something has been read, or when the member asks for it.
 */
export default function NewPickPage() {
  const [location, navigate] = useLocation();
  const searchString = useSearch();
  const me = useMe();
  const create = useCreatePick();
  const preview = useLinkPreview();
  const upload = useUploadImage();
  const shareDraft = useShareDraft();
  const findCover = useFindCover();
  const goBack = useGoBack("/");

  const shared = location === "/share" ? shareParamsFromSearch(searchString) : null;
  const [start, setStart] = useState(() => startFromSearch(searchString));
  const [initial, setInitial] = useState<PickFormValues>(() => startingValues(start));
  const [stage, setStage] = useState<"capture" | "form">("capture");
  const [filledFrom, setFilledFrom] = useState<string | null>(null);
  const [foundCover, setFoundCover] = useState<Cover | null>(null);
  const [formKey, setFormKey] = useState(0);
  const started = useRef(false);

  const applyDraft = (draft: ShareDraft) => {
    setInitial(draftWithStart(draft, start));
    setFilledFrom(draftSource(draft));
    setFoundCover(draft.image_url && draft.cover_source ? { image_url: draft.image_url, source: draft.cover_source } : null);
    setStage("form");
    setFormKey((k) => k + 1); // remount the form with the new starting values
  };

  const startOver = () => {
    setInitial(startingValues(start));
    setFilledFrom(null);
    setFoundCover(null);
    setStage("capture");
    setFormKey((k) => k + 1);
  };

  // A share sheet's message is read straight away. Wait for the member: the request needs the session token.
  useEffect(() => {
    if (!shared || !me.data || started.current) return;
    started.current = true;
    shareDraft.mutate({ ...shared, ...(start.kind ? { kind: start.kind } : {}) }, { onSuccess: applyDraft, onError: () => setStage("form") });
  }, [shared, me.data]);

  const reading = Boolean(shared) && (shareDraft.isPending || shareDraft.isIdle);

  return (
    <div className="container py-10 sm:py-14">
      <PageNav />
      <PageHeader eyebrow="Share one thing" title="What would you tell everyone about?" />
      <div className={cn(PAGE_BODY, "mt-8 space-y-6")}>
        {!me.data || reading ? (
          <div className="space-y-3" role="status" aria-label={reading ? "Reading your message" : "Loading"}>
            {reading ? <p className="text-sm text-muted-foreground">Reading your message…</p> : null}
            <FormSkeleton />
          </div>
        ) : stage === "capture" ? (
          <QuickCapture
            kind={start.kind}
            onClearKind={() => {
              setStart({});
              setInitial(startingValues({}));
            }}
            onDraft={applyDraft}
            onManual={() => setStage("form")}
            readDraft={(req) => shareDraft.mutateAsync(req)}
            uploadImage={(file) => upload.mutateAsync(file)}
            footer={
              <Button type="button" variant="outline" className="rounded-full" onClick={goBack}>
                Cancel
              </Button>
            }
          />
        ) : (
          <>
            {shareDraft.isError && !filledFrom ? (
              <p className="rounded-lg border border-border bg-muted/50 px-4 py-3 text-sm">
                We couldn't read that, so fill it in below. {shareDraft.error.message}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/50 py-2 pl-4 pr-2 text-sm">
              <span>{filledFrom ? `Filled in from ${filledFrom} — check it over, then share.` : "Filling it in yourself."}</span>
              <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={startOver}>
                <RotateCcw aria-hidden /> {filledFrom ? "Start over" : "Use the quick way"}
              </Button>
            </div>
            <PickForm
              key={formKey}
              mode="create"
              initial={initial}
              submitting={create.isPending}
              error={create.error}
              onFetchPreview={(url) => preview.mutateAsync(url)}
              onUpload={(file) => upload.mutateAsync(file)}
              onFindCover={(q) => findCover.mutateAsync(q)}
              initialCover={foundCover}
              onCancel={goBack}
              onSubmit={(payload) =>
                create.mutate(payload as PickCreateInput, {
                  onSuccess: () => navigate("/me"),
                })
              }
            />
          </>
        )}
        <p className="text-center text-sm text-muted-foreground">
          Share straight from WhatsApp or Instagram:{" "}
          <Link href="/share-help" className="underline underline-offset-4">
            set up your phone
          </Link>
        </p>
      </div>
    </div>
  );
}
