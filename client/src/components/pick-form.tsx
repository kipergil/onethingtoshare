import { Check, ImagePlus, Link2, Loader2, Search, Star, X } from "lucide-react";
import { COVER_SOURCE_LABELS, kindHasCatalog, type Cover, type CoverLookupRequest } from "@shared/covers";
import { MAX_CATEGORIES_PER_PICK, PICK_CATEGORIES, keepCategories } from "@shared/categories";
import { useEffect, useRef, useState } from "react";
import { PICK_KINDS, PICK_KIND_CREATOR, PICK_KIND_PROMPTS, type PickKind, type PickStatus } from "@shared/enums";
import { imageSrc, MAX_IMAGES_PER_PICK } from "@shared/images";
import type { PickCreateInput, PickUpdateInput } from "@shared/schemas";
import { normalizeLink } from "@shared/text";
import type { LinkPreview, Pick, UploadedImage } from "@shared/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, fieldErrors } from "@/lib/api";
import { kindLabel } from "@/lib/format";
import { prepareImage } from "@/lib/images";
import { cn } from "@/lib/utils";
import { Disclosure } from "./disclosure";
import { KindIcon } from "./kind-icon";

export interface PickFormValues {
  kind: PickKind | "";
  title: string;
  creator: string;
  note: string;
  link_url: string;
  image_url: string;
  images: string[];
  /** Category values of `kind`, in the order picked. */
  categories: string[];
  status: PickStatus;
}

const TEXT_FIELDS = ["title", "creator", "note", "link_url", "image_url"] as const;

export function valuesFrom(pick?: Partial<Pick>, defaults: { kind?: PickKind } = {}): PickFormValues {
  return {
    kind: pick?.kind ?? defaults.kind ?? "",
    title: pick?.title ?? "",
    creator: pick?.creator ?? "",
    note: pick?.note ?? "",
    link_url: pick?.link_url ?? "",
    image_url: pick?.image_url ?? "",
    images: pick?.images ?? [],
    categories: pick?.categories ?? [],
    status: pick?.status ?? "published",
  };
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * Create: send what the member filled in. Edit: send ONLY what changed, so an edit
 * never overwrites a field the member didn't touch (a cleared field is sent as "").
 */
export function buildPayload(mode: "create" | "edit" | "suggest", initial: PickFormValues, values: PickFormValues): PickCreateInput | PickUpdateInput {
  if (mode === "create") {
    const out: Record<string, unknown> = { kind: values.kind, title: values.title, status: values.status };
    for (const f of TEXT_FIELDS) if (f !== "title" && values[f].trim()) out[f] = values[f];
    if (values.images.length) out.images = values.images;
    if (values.categories.length) out.categories = values.categories;
    return out as PickCreateInput;
  }
  const out: Record<string, unknown> = {};
  if (values.kind !== initial.kind) out.kind = values.kind;
  // A suggestion never carries photos or visibility: those stay with the owner.
  if (mode === "edit" && values.status !== initial.status) out.status = values.status;
  for (const f of TEXT_FIELDS) if (values[f] !== initial[f]) out[f] = values[f];
  if (mode === "edit" && !sameList(values.images, initial.images)) out.images = values.images;
  if (!sameList(values.categories, initial.categories)) out.categories = values.categories;
  return out as PickUpdateInput;
}

/** A new kind keeps only the tags that also belong to it. */
export function withKind(values: PickFormValues, kind: PickKind): PickFormValues {
  return { ...values, kind, categories: keepCategories(kind, values.categories) };
}

/** Adds or removes one tag; adding stops at the limit. */
export function toggleCategory(values: PickFormValues, value: string): PickFormValues {
  if (values.categories.includes(value)) return { ...values, categories: values.categories.filter((c) => c !== value) };
  if (values.categories.length >= MAX_CATEGORIES_PER_PICK) return values;
  return { ...values, categories: [...values.categories, value] };
}

/** How many tags show before "Show all", when the list is long. */
const CATEGORY_PREVIEW = 12;

/** The kind's categories as toggleable tags. Long lists show the first few (and any already picked) until expanded. */
function CategoryPicker({ values, onToggle }: { values: PickFormValues; onToggle: (value: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  if (!values.kind) return null;
  const options = PICK_CATEGORIES[values.kind];
  const long = options.length > CATEGORY_PREVIEW + 2;
  const shown = !long || expanded ? options : options.filter(([v], i) => i < CATEGORY_PREVIEW || values.categories.includes(v));
  const full = values.categories.length >= MAX_CATEGORIES_PER_PICK;

  return (
    <fieldset>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <legend className="label-caps text-muted-foreground">Categories</legend>
        <span className={cn("text-xs tabular-nums", full ? "text-foreground" : "text-muted-foreground")}>
          {values.categories.length}/{MAX_CATEGORIES_PER_PICK}
        </span>
      </div>
      <ul className="flex flex-wrap gap-1.5" aria-label={`Categories for ${kindLabel(values.kind).toLowerCase()}`}>
        {shown.map(([value, label]) => {
          const on = values.categories.includes(value);
          return (
            <li key={value}>
              <button
                type="button"
                aria-pressed={on}
                disabled={!on && full}
                onClick={() => onToggle(value)}
                className={cn(
                  "inline-flex min-h-8 items-center gap-1 rounded-full border px-3 text-[0.8rem] font-medium active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40",
                  on ? "border-accent bg-accent/10 text-accent" : "border-border bg-paper text-foreground/80 hover:border-foreground/40",
                )}
              >
                {on ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
                {label}
              </button>
            </li>
          );
        })}
        {long ? (
          <li>
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              aria-expanded={expanded}
              className="inline-flex min-h-8 items-center rounded-full px-3 text-[0.8rem] font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              {expanded ? "Show fewer" : `Show all ${options.length}`}
            </button>
          </li>
        ) : null}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">Optional. Pick up to {MAX_CATEGORIES_PER_PICK}; they show as tags.</p>
    </fieldset>
  );
}

/** Fills only what the member hasn't typed themselves: a preview never overwrites their words. */
export function applyPreview(values: PickFormValues, p: LinkPreview): PickFormValues {
  return {
    ...values,
    kind: values.kind || p.kind || "",
    title: values.title || p.title?.slice(0, 200) || "",
    creator: values.creator || p.creator || "",
    note: values.note || p.description?.slice(0, 280) || "",
    image_url: values.image_url || p.image || "",
  };
}

/** The lookup a form's current values ask for, or null when there's nothing to look up. */
export function coverQuery(values: PickFormValues): CoverLookupRequest | null {
  const title = values.title.trim();
  if (!values.kind || !kindHasCatalog(values.kind) || !title) return null;
  return { kind: values.kind, title, creator: values.creator.trim() || null };
}

const coverKey = (q: CoverLookupRequest | null) => (q ? `${q.kind}|${q.title.toLowerCase()}|${(q.creator ?? "").toLowerCase()}` : "");

type CoverState = { status: "idle" } | { status: "busy" } | { status: "none" };

type PreviewState = { status: "idle" } | { status: "busy" } | { status: "done"; message: string } | { status: "error"; message: string };

export function PickForm({
  mode,
  initial,
  submitting,
  error,
  onSubmit,
  onCancel,
  onFetchPreview,
  onUpload,
  onFindCover,
  initialCover,
  beforeSubmit,
}: {
  /** "suggest": someone else's pick — no photos or visibility, and the change goes for review. */
  mode: "create" | "edit" | "suggest";
  initial: PickFormValues;
  submitting?: boolean;
  error?: unknown;
  onSubmit: (payload: PickCreateInput | PickUpdateInput) => void;
  /** Leaves without saving; shown as a "Cancel" button next to the submit button. */
  onCancel?: () => void;
  onFetchPreview?: (url: string) => Promise<LinkPreview>;
  onUpload?: (file: Blob) => Promise<UploadedImage>;
  /** Looks a cover up in public catalogues. */
  onFindCover?: (q: CoverLookupRequest) => Promise<Cover | null>;
  /** A catalogue cover already in `initial` (from a share draft), to credit its source. */
  initialCover?: Cover | null;
  /** Extra fields shown just above the submit button (e.g. why a change is suggested). */
  beforeSubmit?: React.ReactNode;
}) {
  const [values, setValues] = useState<PickFormValues>(initial);
  const [preview, setPreview] = useState<PreviewState>({ status: "idle" });
  const [uploading, setUploading] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const errors = fieldErrors(error);
  const set = <K extends keyof PickFormValues>(key: K, value: PickFormValues[K]) => setValues((v) => ({ ...v, [key]: value }));

  // The link comes first: once a valid one sits still for a moment, read the page and fill the rest.
  const lastFetched = useRef<string | null>(normalizeLink(initial.link_url));
  const requestId = useRef(0);
  // Kept in a ref so a parent passing a new function each render doesn't restart the timer.
  const fetchPreview = useRef(onFetchPreview);
  fetchPreview.current = onFetchPreview;
  useEffect(() => {
    if (!fetchPreview.current) return;
    const url = normalizeLink(values.link_url);
    if (!url || url === lastFetched.current) return;
    const timer = setTimeout(async () => {
      lastFetched.current = url;
      const id = ++requestId.current;
      setPreview({ status: "busy" });
      try {
        const p = await fetchPreview.current!(url);
        if (id !== requestId.current) return; // a newer link replaced this one
        setValues((v) => applyPreview(v, p));
        const host = new URL(p.url).hostname.replace(/^www\./, "");
        setPreview(
          p.title
            ? { status: "done", message: `Filled in from ${host} — change anything you like.` }
            : { status: "done", message: `${host} doesn't describe itself; fill in the details below.` },
        );
      } catch (err) {
        if (id !== requestId.current) return;
        setPreview({ status: "error", message: err instanceof Error ? err.message : "Couldn't read that page" });
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [values.link_url]);

  // A cover from a catalogue: looked up by hand ("Find a cover"), or by itself once the
  // member has typed a kind and title and nothing else supplied a picture.
  const [found, setFound] = useState<Cover | null>(initialCover ?? null);
  const [coverState, setCoverState] = useState<CoverState>({ status: "idle" });
  const lastCoverKey = useRef(coverKey(coverQuery(initial)));
  const findCoverRef = useRef(onFindCover);
  findCoverRef.current = onFindCover;
  const needsCover = values.images.length === 0 && !values.image_url && uploading === 0;
  const query = coverQuery(values);

  async function lookUpCover(q: CoverLookupRequest, auto: boolean) {
    if (!findCoverRef.current) return;
    lastCoverKey.current = coverKey(q);
    setCoverState({ status: "busy" });
    try {
      const cover = await findCoverRef.current(q);
      if (lastCoverKey.current !== coverKey(q)) return; // the member typed on; a newer lookup owns the state
      if (cover) {
        // Never replace a picture that arrived meanwhile (a link's page, an upload).
        setValues((v) => (v.images.length === 0 && !v.image_url ? { ...v, image_url: cover.image_url } : v));
        setFound(cover);
        setCoverState({ status: "idle" });
      } else {
        setCoverState(auto ? { status: "idle" } : { status: "none" });
      }
    } catch {
      setCoverState(auto ? { status: "idle" } : { status: "none" });
    }
  }

  useEffect(() => {
    if (!needsCover || !query || preview.status === "busy" || coverKey(query) === lastCoverKey.current) return;
    const timer = setTimeout(() => void lookUpCover(query, true), 1200);
    return () => clearTimeout(timer);
  }, [needsCover, coverKey(query), preview.status]);

  async function addFiles(files: FileList | null) {
    if (!files || !onUpload) return;
    setUploadError(null);
    const room = MAX_IMAGES_PER_PICK - values.images.length - uploading;
    const chosen = Array.from(files).slice(0, Math.max(0, room));
    if (files.length > chosen.length) setUploadError(`Up to ${MAX_IMAGES_PER_PICK} photos per item.`);
    await Promise.all(
      chosen.map(async (file) => {
        setUploading((n) => n + 1);
        try {
          const { id } = await onUpload(await prepareImage(file));
          setValues((v) => (v.images.length < MAX_IMAGES_PER_PICK ? { ...v, images: [...v.images, id] } : v));
        } catch (err) {
          setUploadError(err instanceof Error ? err.message : "That upload failed");
        } finally {
          setUploading((n) => n - 1);
        }
      }),
    );
  }

  const creator = values.kind ? PICK_KIND_CREATOR[values.kind] : { label: "By", placeholder: "Who made it" };
  const canSubmit = values.kind !== "" && values.title.trim() !== "" && !submitting && uploading === 0;
  const generalError = error instanceof ApiError && !Object.keys(errors).length ? error.message : null;
  const roomForPhotos = values.images.length + uploading < MAX_IMAGES_PER_PICK;

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSubmit) onSubmit(buildPayload(mode, initial, values));
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="link_url">Link</Label>
        <div className="relative">
          <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            id="link_url"
            inputMode="url"
            autoComplete="url"
            className="pl-9 pr-9"
            value={values.link_url}
            onChange={(e) => set("link_url", e.target.value)}
            placeholder="Paste a link — we'll fill in the details"
            aria-invalid={!!errors.link_url}
            aria-describedby="link-status"
          />
          {preview.status === "busy" ? (
            <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-label="Reading the page" />
          ) : null}
        </div>
        <p id="link-status" role="status" className={cn("text-xs", preview.status === "error" || errors.link_url ? "text-destructive" : "text-muted-foreground")}>
          {errors.link_url ??
            (preview.status === "busy"
              ? "Reading the page…"
              : preview.status === "done" || preview.status === "error"
                ? preview.message
                : "Optional. Any page about it — a review, a shop listing, a map pin — and we'll borrow its details.")}
        </p>
      </div>

      <fieldset>
        <legend className="label-caps mb-2 text-muted-foreground">What kind of thing?</legend>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Kind">
          {PICK_KINDS.map((k) => {
            const selected = values.kind === k;
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setValues((v) => withKind(v, k))}
                className={cn(
                  "inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm font-medium",
                  selected ? "border-primary bg-primary text-primary-foreground" : "border-border bg-paper hover:border-foreground/40",
                )}
              >
                <KindIcon kind={k} className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden />
                {kindLabel(k)}
              </button>
            );
          })}
        </div>
        {errors.kind ? <p className="mt-2 text-sm text-destructive">{errors.kind}</p> : null}
      </fieldset>

      <CategoryPicker values={values} onToggle={(value) => setValues((v) => toggleCategory(v, value))} />

      <div className="space-y-2">
        <Label htmlFor="title">Title</Label>
        {values.kind ? <p className="font-display text-lg italic text-muted-foreground">{PICK_KIND_PROMPTS[values.kind]}</p> : null}
        <Input id="title" value={values.title} maxLength={200} onChange={(e) => set("title", e.target.value)} placeholder="The Odyssey" aria-invalid={!!errors.title} />
        {errors.title ? <p className="text-sm text-destructive">{errors.title}</p> : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="creator">{creator.label}</Label>
        <Input id="creator" value={values.creator} maxLength={200} onChange={(e) => set("creator", e.target.value)} placeholder={creator.placeholder} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="note">Why share it?</Label>
        <Textarea id="note" value={values.note} maxLength={600} rows={3} onChange={(e) => set("note", e.target.value)} placeholder="One or two lines that would convince a friend." />
        <p className="text-right text-xs text-muted-foreground tabular-nums">{values.note.length}/600</p>
      </div>

      <section aria-labelledby="photos-label" className="space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="photos-label" className="text-sm font-medium">
            {mode === "suggest" ? "Cover" : "Photos"}
          </h2>
          {mode === "suggest" ? (
            <span className="text-xs text-muted-foreground">Photos stay with the person who shared it</span>
          ) : (
            <span className="text-xs text-muted-foreground tabular-nums">
              {values.images.length}/{MAX_IMAGES_PER_PICK} · the first is the cover
            </span>
          )}
        </div>
        {mode === "suggest" ? null : (
        <ul className="flex flex-wrap gap-3">
          {values.images.map((id, i) => (
            <li key={id} className="relative">
              <img src={imageSrc(id, 160)} alt={`Photo ${i + 1}`} className="h-24 w-20 rounded-md object-cover shadow-sm" />
              {i === 0 ? <span className="label-caps absolute bottom-1 left-1 rounded bg-background/90 px-1.5 py-0.5 text-[0.6rem]">Cover</span> : null}
              <div className="absolute -right-2 -top-2 flex gap-1">
                {i > 0 ? (
                  <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    className="h-7 w-7 rounded-full shadow-sm"
                    aria-label={`Make photo ${i + 1} the cover`}
                    onClick={() => set("images", [id, ...values.images.filter((x) => x !== id)])}
                  >
                    <Star />
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  className="h-7 w-7 rounded-full shadow-sm"
                  aria-label={`Remove photo ${i + 1}`}
                  onClick={() => set("images", values.images.filter((x) => x !== id))}
                >
                  <X />
                </Button>
              </div>
            </li>
          ))}
          {Array.from({ length: uploading }, (_, i) => (
            <li key={`uploading-${i}`} className="flex h-24 w-20 items-center justify-center rounded-md bg-muted" aria-label="Uploading">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-hidden />
            </li>
          ))}
          {onUpload && roomForPhotos ? (
            <li>
              <label className="flex h-24 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border bg-paper text-xs font-semibold text-muted-foreground hover:border-foreground/40 hover:text-foreground focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 active:scale-[0.98]">
                <ImagePlus className="h-5 w-5" aria-hidden />
                Add
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  className="sr-only"
                  aria-label="Add photos"
                  onChange={(e) => {
                    void addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            </li>
          ) : null}
        </ul>
        )}
        {values.images.length === 0 && values.image_url ? (
          <div className="flex items-center gap-3 rounded-lg bg-muted/60 p-2 pr-3">
            <img src={values.image_url} alt="" referrerPolicy="no-referrer" className="h-14 w-11 rounded object-cover" />
            <p className="flex-1 text-xs text-muted-foreground">
              {found && found.image_url === values.image_url
                ? `Cover found on ${COVER_SOURCE_LABELS[found.source]}. Upload a photo to use your own.`
                : "Using the picture from the link as the cover. Upload a photo to use your own."}
            </p>
            <Button type="button" variant="ghost" size="sm" onClick={() => set("image_url", "")}>
              Remove
            </Button>
          </div>
        ) : null}
        {needsCover && onFindCover && query ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              disabled={coverState.status === "busy"}
              onClick={() => void lookUpCover(query, false)}
            >
              {coverState.status === "busy" ? <Loader2 className="animate-spin" aria-hidden /> : <Search aria-hidden />}
              {coverState.status === "busy" ? "Looking for a cover…" : "Find a cover"}
            </Button>
            {coverState.status === "none" ? (
              <p className="text-xs text-muted-foreground" role="status">
                No cover found for that — add a photo instead.
              </p>
            ) : null}
          </div>
        ) : null}
        {uploadError || errors.images ? (
          <p className="text-sm text-destructive" role="alert">
            {uploadError ?? errors.images}
          </p>
        ) : null}
      </section>

      {mode === "suggest" ? null : (
      <Disclosure title="Visibility" hint="Publish now, or keep it as a private draft">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Visibility">
          {(["published", "draft"] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={values.status === s}
              onClick={() => set("status", s)}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium",
                values.status === s ? "border-primary bg-primary text-primary-foreground" : "border-border bg-paper hover:border-foreground/40",
              )}
            >
              {s === "published" ? "Published" : "Draft"}
            </button>
          ))}
        </div>
      </Disclosure>
      )}

      {beforeSubmit}

      {generalError ? (
        <p className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">
          {generalError}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" disabled={!canSubmit}>
          {submitting ? <Loader2 className="animate-spin" /> : null}
          {mode === "create" ? "Share it" : mode === "suggest" ? "Send for review" : "Save changes"}
        </Button>
        {onCancel ? (
          <Button type="button" variant="outline" size="lg" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
        ) : null}
        {uploading > 0 ? <span className="text-sm text-muted-foreground">Waiting for photos to finish uploading…</span> : null}
      </div>
    </form>
  );
}
