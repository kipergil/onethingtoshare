import { ClipboardPaste, ImagePlus, Loader2, PencilLine, Sparkles, X } from "lucide-react";
import { useRef, useState } from "react";
import type { PickKind } from "@shared/enums";
import { SHARE_TEXT_MAX, type ShareDraft, type ShareDraftRequest } from "@shared/share";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { kindPlural } from "@/lib/format";
import { prepareImage } from "@/lib/images";
import { cn } from "@/lib/utils";

/** The first image in a clipboard or drop, if any. */
export function firstImage(items: Iterable<{ type: string; getAsFile?: () => File | null }> | null | undefined): File | null {
  for (const item of items ?? []) {
    if (item.type.startsWith("image/")) {
      const file = item.getAsFile?.();
      if (file) return file;
    }
  }
  return null;
}

type Status = { busy: false; error?: string } | { busy: true; what: string };

/**
 * The quick way in: paste a link, a message or a caption, paste or pick an image (a product
 * photo, a screenshot of a post), and the server reads it into a draft. `kind` is the section
 * the member came from, passed along as a hint.
 */
export function QuickCapture({
  kind,
  onClearKind,
  onDraft,
  onManual,
  footer,
  readDraft,
  uploadImage,
}: {
  kind?: PickKind;
  onClearKind: () => void;
  onDraft: (draft: ShareDraft) => void;
  onManual: () => void;
  /** Shown at the end of the bottom row, e.g. a Cancel button. */
  footer?: React.ReactNode;
  readDraft: (req: ShareDraftRequest) => Promise<ShareDraft>;
  uploadImage: (file: Blob) => Promise<{ id: string }>;
}) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<Status>({ busy: false });
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  async function run(what: string, work: () => Promise<ShareDraft>) {
    setStatus({ busy: true, what });
    try {
      onDraft(await work());
    } catch (err) {
      setStatus({ busy: false, error: err instanceof Error ? err.message : "That didn't work — try again" });
    }
  }

  const readText = (value: string) => {
    const t = value.trim();
    if (!t) return;
    void run("Reading your message…", () => readDraft({ text: t.slice(0, SHARE_TEXT_MAX), ...(kind ? { kind } : {}) }));
  };

  const readImage = (file: Blob) =>
    run("Reading your image…", async () => {
      const { id } = await uploadImage(await prepareImage(file));
      return readDraft({ image: id, ...(text.trim() ? { text: text.trim().slice(0, SHARE_TEXT_MAX) } : {}), ...(kind ? { kind } : {}) });
    });

  /** The clipboard button: an image if there is one, else text, read straight away. */
  async function pasteFromClipboard() {
    setStatus({ busy: false });
    try {
      if (navigator.clipboard?.read) {
        for (const item of await navigator.clipboard.read()) {
          const type = item.types.find((t) => t.startsWith("image/"));
          if (type) return void readImage(await item.getType(type));
        }
      }
      const pasted = (await navigator.clipboard?.readText?.()) ?? "";
      if (!pasted.trim()) {
        setStatus({ busy: false, error: "The clipboard is empty — copy a link, a message or an image first" });
        return;
      }
      setText(pasted);
      readText(pasted);
    } catch {
      // Blocked or unsupported (some browsers only allow a real paste): fall back to the box.
      textRef.current?.focus();
      setStatus({ busy: false, error: "Your browser didn't let us read the clipboard — paste into the box instead (long-press, or Ctrl/⌘ + V)" });
    }
  }

  return (
    <section
      aria-labelledby="quick-title"
      className={cn(
        "rounded-2xl border border-border bg-paper p-4 shadow-sm sm:p-5",
        dragging && "border-accent ring-2 ring-accent/30",
      )}
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer.items).some((i) => i.type.startsWith("image/"))) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        setDragging(false);
        const file = firstImage(Array.from(e.dataTransfer.items));
        if (file) {
          e.preventDefault();
          void readImage(file);
        }
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="quick-title" className="font-display text-xl font-semibold tracking-tight">
          Add it the quick way
        </h2>
        {kind ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-muted py-1 pl-3 pr-1 text-xs font-medium">
            Adding to {kindPlural(kind)}
            <button type="button" onClick={onClearKind} aria-label="Don't assume a kind" className="rounded-full p-1 hover:bg-background active:scale-95">
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Paste a link, a message or a caption, or add a photo or screenshot. We'll fill in the details.</p>

      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          readText(text);
        }}
      >
        <label htmlFor="quick-text" className="sr-only">
          Link, message or caption
        </label>
        <Textarea
          id="quick-text"
          ref={textRef}
          rows={3}
          maxLength={SHARE_TEXT_MAX}
          value={text}
          disabled={status.busy}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const file = firstImage(Array.from(e.clipboardData.items));
            if (file) {
              e.preventDefault();
              void readImage(file);
            }
          }}
          placeholder="e.g. You have to watch Past Lives https://letterboxd.com/film/past-lives/"
          className="resize-none"
        />

        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="rounded-full" disabled={status.busy} onClick={() => void pasteFromClipboard()}>
            <ClipboardPaste aria-hidden /> Paste from clipboard
          </Button>
          <Button type="button" variant="outline" className="rounded-full" disabled={status.busy} onClick={() => fileInput.current?.click()}>
            <ImagePlus aria-hidden /> Photo or screenshot
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            tabIndex={-1}
            aria-label="Choose a photo or screenshot"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void readImage(file);
            }}
          />
          <Button type="submit" className="rounded-full sm:ml-auto" disabled={status.busy || !text.trim()}>
            {status.busy ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
            Fill it in
          </Button>
        </div>
      </form>

      <p role="status" className={cn("mt-3 min-h-5 text-sm", !status.busy && status.error ? "text-destructive" : "text-muted-foreground")}>
        {status.busy ? status.what : (status.error ?? "")}
      </p>

      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <Button type="button" variant="ghost" size="sm" className="-ml-2 rounded-full text-muted-foreground" onClick={onManual} disabled={status.busy}>
          <PencilLine aria-hidden /> Fill in the details myself
        </Button>
        {footer}
      </div>
    </section>
  );
}
