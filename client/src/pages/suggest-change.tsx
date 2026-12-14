import { CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { Link, Redirect, useParams } from "wouter";
import type { PickUpdateInput } from "@shared/schemas";
import { PAGE_BODY, PageHeader } from "@/components/page-header";
import { PageNav, useGoBack } from "@/components/page-nav";
import { PickForm, valuesFrom } from "@/components/pick-form";
import { FormSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { nameOf } from "@/lib/format";
import { viewerCan } from "@/lib/permissions";
import { useFindCover, useLinkPreview, useMe, usePick, useSuggestChange } from "@/lib/queries";
import NotFound from "./not-found";

/**
 * Suggest a change to someone else's pick: the same form as an edit (minus photos and
 * visibility). Nothing changes until the owner, an editor or an admin approves it.
 */
export default function SuggestChangePage() {
  const { id } = useParams<{ id: string }>();
  const me = useMe();
  const pick = usePick(id);
  const suggest = useSuggestChange(id);
  const preview = useLinkPreview();
  const findCover = useFindCover();
  const [message, setMessage] = useState("");
  const goBack = useGoBack(`/p/${id}`);

  if (pick.error instanceof ApiError && pick.error.status === 404) return <NotFound />;
  // The owner, editors and admins just edit it.
  if (pick.data && me.data && viewerCan(me.data.member, pick.data).edit) return <Redirect to={`/picks/${pick.data.id}/edit`} replace />;

  if (suggest.isSuccess && pick.data) {
    return (
      <div className="container py-10 sm:py-14">
        <div className="mx-auto max-w-2xl rounded-lg border border-border bg-paper p-6 sm:p-8" role="status">
          <CheckCircle2 className="h-8 w-8 text-accent" aria-hidden />
          <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight">Sent for review</h1>
          <p className="mt-2 text-foreground/80">
            {nameOf(pick.data.member)}, an editor or an admin will look at your suggestion for “{pick.data.title}”. It shows up on the item once it's approved.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button asChild className="rounded-full">
              <Link href={`/p/${pick.data.id}`}>Back to the item</Link>
            </Button>
            <Button asChild variant="outline" className="rounded-full">
              <Link href="/review?scope=mine">Your suggestions</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container py-10 sm:py-14">
      <PageNav fallback={`/p/${id}`} fallbackLabel="Item" />
      <PageHeader
        eyebrow="Suggest a change"
        title={pick.data?.title ?? " "}
        description={
          pick.data ? (
            <p>Shared by {nameOf(pick.data.member)}. Fix what's wrong or missing — they, an editor or an admin approves it before it shows.</p>
          ) : null
        }
      />
      <div className={cn(PAGE_BODY, "mt-8")}>
        {!pick.data || !me.data ? (
          <FormSkeleton />
        ) : (
          <PickForm
            key={pick.data.id}
            mode="suggest"
            initial={valuesFrom(pick.data)}
            submitting={suggest.isPending}
            error={suggest.error}
            onFetchPreview={(url) => preview.mutateAsync(url)}
            onFindCover={(q) => findCover.mutateAsync(q)}
            beforeSubmit={
              <div className="space-y-2">
                <Label htmlFor="suggest-message">Why this change? (optional)</Label>
                <Textarea
                  id="suggest-message"
                  value={message}
                  maxLength={500}
                  rows={2}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="e.g. The director's name was misspelt."
                />
              </div>
            }
            onCancel={goBack}
            onSubmit={(payload) => suggest.mutate({ changes: payload as Omit<PickUpdateInput, "images" | "status">, ...(message.trim() ? { message: message.trim() } : {}) })}
          />
        )}
      </div>
    </div>
  );
}
