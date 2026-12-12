import { useLocation, useParams } from "wouter";
import { currentSeason } from "@shared/schemas";
import type { PickUpdateInput } from "@shared/schemas";
import { PickForm, valuesFrom } from "@/components/pick-form";
import { FormSkeleton } from "@/components/skeletons";
import { ApiError } from "@/lib/api";
import { useLinkPreview, useMe, usePick, useUpdatePick } from "@/lib/queries";
import NotFound from "./not-found";

export default function EditPickPage() {
  const { id } = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const me = useMe();
  const pick = usePick(id);
  const update = useUpdatePick(id);
  const preview = useLinkPreview();

  if (pick.error instanceof ApiError && pick.error.status === 404) return <NotFound />;
  const forbidden = pick.data && me.data && pick.data.member.id !== me.data.member.id && !me.data.member.is_admin;
  if (forbidden) return <NotFound />;

  return (
    <div className="container max-w-2xl py-10 sm:py-14">
      <p className="label-caps text-muted-foreground">Edit</p>
      <h1 className="mt-2 font-display text-5xl font-semibold tracking-tight">{pick.data?.title ?? " "}</h1>
      <div className="mt-8">
        {!pick.data || !me.data ? (
          <FormSkeleton />
        ) : (
          <PickForm
            key={pick.data.id}
            mode="edit"
            initial={valuesFrom(pick.data, { season: currentSeason() })}
            limits={me.data.limits}
            submitting={update.isPending}
            error={update.error}
            onFetchPreview={(url) => preview.mutateAsync(url)}
            onSubmit={(payload) => update.mutate(payload as PickUpdateInput, { onSuccess: () => navigate("/me") })}
          />
        )}
      </div>
    </div>
  );
}
