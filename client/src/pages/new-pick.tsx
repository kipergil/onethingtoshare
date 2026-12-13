import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { isPickKind } from "@shared/enums";
import type { PickCreateInput } from "@shared/schemas";
import { shareParamsFromSearch, type ShareDraft } from "@shared/share";
import { MessageImport } from "@/components/message-import";
import { PickForm, valuesFrom, type PickFormValues } from "@/components/pick-form";
import { FormSkeleton } from "@/components/skeletons";
import { useCreatePick, useLinkPreview, useMe, useShareDraft, useUploadImage } from "@/lib/queries";

/** A draft from a forwarded message, as form values. Empty fields stay empty for the member. */
export function valuesFromDraft(draft: ShareDraft): PickFormValues {
  return valuesFrom({
    kind: draft.kind ?? undefined,
    title: draft.title ?? undefined,
    creator: draft.creator,
    note: draft.note,
    link_url: draft.link_url,
    image_url: draft.image_url,
    categories: draft.categories,
  });
}

/**
 * /new — and /share, where a phone's share sheet, an Apple Shortcut or a bookmarklet
 * lands with ?text=&url=&title=. The shared message is read into a draft first.
 */
export default function NewPickPage() {
  const [location, navigate] = useLocation();
  const searchString = useSearch();
  const search = new URLSearchParams(searchString);
  const kindParam = search.get("kind");
  const me = useMe();
  const create = useCreatePick();
  const preview = useLinkPreview();
  const upload = useUploadImage();
  const shareDraft = useShareDraft();

  const shared = location === "/share" ? shareParamsFromSearch(searchString) : null;
  const [initial, setInitial] = useState<PickFormValues>(() =>
    valuesFrom(undefined, { kind: isPickKind(kindParam) ? kindParam : undefined }),
  );
  const [formKey, setFormKey] = useState(0);
  const [fromMessage, setFromMessage] = useState(false);
  const started = useRef(false);

  const applyDraft = (draft: ShareDraft) => {
    setInitial(valuesFromDraft(draft));
    setFromMessage(true);
    setFormKey((k) => k + 1); // remount the form with the new starting values
  };

  // Wait for the member: the request needs the session token, which may still be loading.
  useEffect(() => {
    if (!shared || !me.data || started.current) return;
    started.current = true;
    shareDraft.mutate(shared, { onSuccess: applyDraft });
  }, [shared, me.data]);

  const reading = Boolean(shared) && (shareDraft.isPending || shareDraft.isIdle);

  return (
    <div className="container max-w-2xl py-10 sm:py-14">
      <p className="label-caps text-muted-foreground">Share one thing</p>
      <h1 className="mt-2 font-display text-5xl font-semibold tracking-tight">What would you tell everyone about?</h1>
      <div className="mt-8 space-y-6">
        {!me.data || reading ? (
          <div className="space-y-3" role="status" aria-label={reading ? "Reading your message" : "Loading"}>
            {reading ? <p className="text-sm text-muted-foreground">Reading your message…</p> : null}
            <FormSkeleton />
          </div>
        ) : (
          <>
            {shareDraft.isError ? (
              <p className="rounded-lg border border-border bg-muted/50 px-4 py-3 text-sm">
                We couldn't read that message, so fill it in below. {shareDraft.error.message}
              </p>
            ) : null}
            {fromMessage ? (
              <p className="rounded-lg border border-border bg-muted/50 px-4 py-3 text-sm">
                Filled in from your message — check it over, then share.
              </p>
            ) : (
              <MessageImport onDraft={applyDraft} />
            )}
            <PickForm
              key={formKey}
              mode="create"
              initial={initial}
              submitting={create.isPending}
              error={create.error}
              onFetchPreview={(url) => preview.mutateAsync(url)}
              onUpload={(file) => upload.mutateAsync(file)}
              onSubmit={(payload) =>
                create.mutate(payload as PickCreateInput, {
                  onSuccess: () => navigate("/me"),
                })
              }
            />
            <p className="text-center text-sm text-muted-foreground">
              Share straight from WhatsApp or Instagram:{" "}
              <Link href="/share-help" className="underline underline-offset-4">
                set up your phone
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
