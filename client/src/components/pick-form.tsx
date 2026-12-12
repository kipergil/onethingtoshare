import { Loader2, Lock, Wand2 } from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";
import { PICK_KINDS, PICK_KIND_PROMPTS, type PickKind, type PickStatus } from "@shared/enums";
import type { TierLimits } from "@shared/limits";
import type { PickCreateInput, PickUpdateInput } from "@shared/schemas";
import type { LinkPreview, Pick, SeasonUsage } from "@shared/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, fieldErrors } from "@/lib/api";
import { kindLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Disclosure } from "./disclosure";
import { KindIcon } from "./kind-icon";

export interface PickFormValues {
  kind: PickKind | "";
  title: string;
  creator: string;
  note: string;
  season: string;
  link_url: string;
  image_url: string;
  place: string;
  status: PickStatus;
}

const TEXT_FIELDS = ["title", "creator", "note", "link_url", "image_url", "place"] as const;

export function valuesFrom(pick: Partial<Pick> | undefined, defaults: { kind?: PickKind; season: number }): PickFormValues {
  return {
    kind: pick?.kind ?? defaults.kind ?? "",
    title: pick?.title ?? "",
    creator: pick?.creator ?? "",
    note: pick?.note ?? "",
    season: String(pick?.season ?? defaults.season),
    link_url: pick?.link_url ?? "",
    image_url: pick?.image_url ?? "",
    place: pick?.place ?? "",
    status: pick?.status ?? "published",
  };
}

/**
 * Create: send what the member filled in. Edit: send ONLY what changed, so an edit
 * never overwrites a field the member didn't touch (a cleared field is sent as "").
 */
export function buildPayload(mode: "create" | "edit", initial: PickFormValues, values: PickFormValues): PickCreateInput | PickUpdateInput {
  if (mode === "create") {
    const out: Record<string, unknown> = { kind: values.kind, title: values.title, status: values.status, season: Number(values.season) };
    for (const f of TEXT_FIELDS) if (f !== "title" && values[f].trim()) out[f] = values[f];
    return out as PickCreateInput;
  }
  const out: Record<string, unknown> = {};
  if (values.kind !== initial.kind) out.kind = values.kind;
  if (values.status !== initial.status) out.status = values.status;
  if (values.season !== initial.season) out.season = Number(values.season);
  for (const f of TEXT_FIELDS) if (values[f] !== initial[f]) out[f] = values[f];
  return out as PickUpdateInput;
}

export function PickForm({
  mode,
  initial,
  limits,
  usage,
  submitting,
  error,
  onSubmit,
  onFetchPreview,
}: {
  mode: "create" | "edit";
  initial: PickFormValues;
  limits: TierLimits;
  usage?: SeasonUsage;
  submitting?: boolean;
  error?: unknown;
  onSubmit: (payload: PickCreateInput | PickUpdateInput) => void;
  onFetchPreview?: (url: string) => Promise<LinkPreview>;
}) {
  const [values, setValues] = useState<PickFormValues>(initial);
  const [previewState, setPreviewState] = useState<{ busy: boolean; message?: string }>({ busy: false });
  const errors = fieldErrors(error);
  const set = <K extends keyof PickFormValues>(key: K, value: PickFormValues[K]) => setValues((v) => ({ ...v, [key]: value }));

  const isFull = (kind: PickKind) =>
    mode === "create" && !!usage && usage.season === Number(values.season) && (usage.byKind[kind] ?? 0) >= limits.picksPerKindPerSeason;

  async function fillFromLink() {
    if (!onFetchPreview || !values.link_url.trim()) return;
    setPreviewState({ busy: true });
    try {
      const p = await onFetchPreview(values.link_url);
      setValues((v) => ({
        ...v,
        link_url: p.url,
        title: v.title || p.title || "",
        note: v.note || p.description?.slice(0, 280) || "",
        image_url: v.image_url || p.image || "",
      }));
      setPreviewState({ busy: false, message: p.title ? `Filled from ${new URL(p.url).hostname}` : "Nothing to fill from that page" });
    } catch (err) {
      setPreviewState({ busy: false, message: err instanceof Error ? err.message : "Couldn't read that page" });
    }
  }

  const canSubmit = values.kind !== "" && values.title.trim() !== "" && !submitting;
  const generalError = error instanceof ApiError && !Object.keys(errors).length ? error.message : null;

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSubmit) onSubmit(buildPayload(mode, initial, values));
      }}
    >
      <fieldset>
        <legend className="label-caps mb-3 text-muted-foreground">What kind of thing?</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" role="radiogroup" aria-label="Kind">
          {PICK_KINDS.map((k) => {
            const full = isFull(k);
            const selected = values.kind === k;
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={full}
                title={full ? `You've already shared your ${kindLabel(k).toLowerCase()} for ${values.season}` : undefined}
                onClick={() => set("kind", k)}
                className={cn(
                  "flex flex-col items-center gap-1.5 rounded-lg border px-2 py-3 text-xs font-semibold",
                  selected ? "border-primary bg-primary text-primary-foreground" : "border-border bg-paper hover:border-foreground/40",
                  full && "cursor-not-allowed opacity-45",
                )}
              >
                <KindIcon kind={k} className="h-5 w-5" strokeWidth={1.5} />
                {kindLabel(k)}
                {full ? <span className="text-[0.65rem] font-medium">shared</span> : null}
              </button>
            );
          })}
        </div>
        {errors.kind ? <p className="mt-2 text-sm text-destructive">{errors.kind}</p> : null}
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="title">Title</Label>
        {values.kind ? <p className="font-display text-lg italic text-muted-foreground">{PICK_KIND_PROMPTS[values.kind]}</p> : null}
        <Input id="title" value={values.title} maxLength={200} onChange={(e) => set("title", e.target.value)} placeholder="The Odyssey" aria-invalid={!!errors.title} />
        {errors.title ? <p className="text-sm text-destructive">{errors.title}</p> : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="creator">By</Label>
        <Input id="creator" value={values.creator} maxLength={200} onChange={(e) => set("creator", e.target.value)} placeholder="Director, author, maker…" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="note">Why share it?</Label>
        <Textarea id="note" value={values.note} maxLength={600} rows={3} onChange={(e) => set("note", e.target.value)} placeholder="One or two lines that would convince a friend." />
        <p className="text-right text-xs text-muted-foreground tabular-nums">{values.note.length}/600</p>
      </div>

      <Disclosure title="Link and cover" hint="Add a link, fill details from it, or set a cover image">
        <div className="space-y-2">
          <Label htmlFor="link_url">Link</Label>
          <div className="flex gap-2">
            <Input id="link_url" inputMode="url" value={values.link_url} onChange={(e) => set("link_url", e.target.value)} placeholder="https://…" aria-invalid={!!errors.link_url} />
            {onFetchPreview ? (
              <Button type="button" variant="secondary" onClick={fillFromLink} disabled={!values.link_url.trim() || previewState.busy}>
                {previewState.busy ? <Loader2 className="animate-spin" /> : <Wand2 />}
                Fill
              </Button>
            ) : null}
          </div>
          {errors.link_url ? <p className="text-sm text-destructive">{errors.link_url}</p> : null}
          {previewState.message ? <p className="text-xs text-muted-foreground" role="status">{previewState.message}</p> : null}
        </div>
        <div className="space-y-2">
          <Label htmlFor="image_url">Cover image link</Label>
          <Input id="image_url" inputMode="url" value={values.image_url} onChange={(e) => set("image_url", e.target.value)} placeholder="https://…/cover.jpg" aria-invalid={!!errors.image_url} />
          {errors.image_url ? <p className="text-sm text-destructive">{errors.image_url}</p> : <p className="text-xs text-muted-foreground">Leave empty for a typographic cover.</p>}
        </div>
      </Disclosure>

      <Disclosure title="Where and when" hint="A location, and which year this is a favourite of">
        <div className="space-y-2">
          <Label htmlFor="place">Where</Label>
          <Input id="place" value={values.place} maxLength={200} onChange={(e) => set("place", e.target.value)} placeholder="City, venue or neighbourhood" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="season">Season</Label>
          <Input id="season" type="number" inputMode="numeric" className="w-32 tabular-nums" value={values.season} onChange={(e) => set("season", e.target.value)} aria-invalid={!!errors.season} />
          {errors.season ? <p className="text-sm text-destructive">{errors.season}</p> : null}
        </div>
      </Disclosure>

      <Disclosure title="Visibility" hint={limits.drafts ? "Publish now or keep it as a draft" : "Drafts are part of Plus"}>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Visibility">
          {(["published", "draft"] as const).map((s) => {
            const locked = s === "draft" && !limits.drafts && initial.status !== "draft";
            return (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={values.status === s}
                disabled={locked}
                onClick={() => set("status", s)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium",
                  values.status === s ? "border-primary bg-primary text-primary-foreground" : "border-border bg-paper hover:border-foreground/40",
                  locked && "cursor-not-allowed opacity-50",
                )}
              >
                {locked ? <Lock className="h-3.5 w-3.5" aria-label="Locked" /> : null}
                {s === "published" ? "Published" : "Draft"}
              </button>
            );
          })}
        </div>
        {!limits.drafts ? (
          <p className="text-sm text-muted-foreground">
            Keep private drafts with{" "}
            <Link href="/pricing" className="font-semibold text-accent underline-offset-4 hover:underline">
              Plus
            </Link>
            .
          </p>
        ) : null}
      </Disclosure>

      {generalError ? (
        <p className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">
          {generalError}
          {error instanceof ApiError && (error.code === "quota_exceeded" || error.code === "feature_locked") ? (
            <>
              {" "}
              <Link href="/pricing" className="font-semibold underline underline-offset-4">
                See Plus
              </Link>
            </>
          ) : null}
        </p>
      ) : null}

      <div className="flex items-center gap-3">
        <Button type="submit" size="lg" disabled={!canSubmit}>
          {submitting ? <Loader2 className="animate-spin" /> : null}
          {mode === "create" ? "Share it" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
