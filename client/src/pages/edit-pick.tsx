import { Redirect, useParams } from "wouter";
import type { PickUpdateInput } from "@shared/schemas";
import { PAGE_BODY, PageHeader } from "@/components/page-header";
import { PageNav, useGoBack } from "@/components/page-nav";
import { PickForm, valuesFrom } from "@/components/pick-form";
import { FormSkeleton } from "@/components/skeletons";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useFindCover, useLinkPreview, useMe, usePick, useUpdatePick, useUploadImage } from "@/lib/queries";
import { viewerCan } from "@/lib/permissions";
import NotFound from "./not-found";

export default function EditPickPage() {
  const { id } = useParams<{ id: string }>();
  const me = useMe();
  const pick = usePick(id);
  const update = useUpdatePick(id);
  const preview = useLinkPreview();
  const upload = useUploadImage();
  const findCover = useFindCover();
  const goBack = useGoBack(`/p/${id}`);

  if (pick.error instanceof ApiError && pick.error.status === 404) return <NotFound />;
  // Someone who can't edit it directly suggests a change instead.
  if (pick.data && me.data && !viewerCan(me.data.member, pick.data).edit) return <Redirect to={`/picks/${pick.data.id}/suggest`} replace />;

  return (
    <div className="container py-10 sm:py-14">
      <PageNav fallback={`/p/${id}`} fallbackLabel="Item" />
      <PageHeader eyebrow="Edit" title={pick.data?.title ?? " "} />
      <div className={cn(PAGE_BODY, "mt-8")}>
        {!pick.data || !me.data ? (
          <FormSkeleton />
        ) : (
          <PickForm
            key={pick.data.id}
            mode="edit"
            initial={valuesFrom(pick.data)}
            submitting={update.isPending}
            error={update.error}
            onFetchPreview={(url) => preview.mutateAsync(url)}
            onUpload={(file) => upload.mutateAsync(file)}
            onFindCover={(q) => findCover.mutateAsync(q)}
            onCancel={goBack}
            onSubmit={(payload) => update.mutate(payload as PickUpdateInput, { onSuccess: goBack })}
          />
        )}
      </div>
    </div>
  );
}
