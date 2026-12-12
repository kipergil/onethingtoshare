import { useLocation, useSearch } from "wouter";
import { isPickKind } from "@shared/enums";
import { currentSeason } from "@shared/schemas";
import type { PickCreateInput } from "@shared/schemas";
import { PickForm, valuesFrom } from "@/components/pick-form";
import { FormSkeleton } from "@/components/skeletons";
import { useCreatePick, useLinkPreview, useMe } from "@/lib/queries";

export default function NewPickPage() {
  const [, navigate] = useLocation();
  const search = new URLSearchParams(useSearch());
  const kindParam = search.get("kind");
  const me = useMe();
  const create = useCreatePick();
  const preview = useLinkPreview();

  return (
    <div className="container max-w-2xl py-10 sm:py-14">
      <p className="label-caps text-muted-foreground">Share one thing</p>
      <h1 className="mt-2 font-display text-5xl font-semibold tracking-tight">What would you tell everyone about?</h1>
      <div className="mt-8">
        {!me.data ? (
          <FormSkeleton />
        ) : (
          <PickForm
            mode="create"
            initial={valuesFrom(undefined, { kind: isPickKind(kindParam) ? kindParam : undefined, season: currentSeason() })}
            limits={me.data.limits}
            usage={me.data.usage}
            submitting={create.isPending}
            error={create.error}
            onFetchPreview={(url) => preview.mutateAsync(url)}
            onSubmit={(payload) =>
              create.mutate(payload as PickCreateInput, {
                onSuccess: () => navigate("/me"),
              })
            }
          />
        )}
      </div>
    </div>
  );
}
