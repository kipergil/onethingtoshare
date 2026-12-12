import { Sparkles } from "lucide-react";
import { useState } from "react";
import type { ShareDraft } from "@shared/share";
import { SHARE_TEXT_MAX } from "@shared/share";
import { Disclosure } from "@/components/disclosure";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useShareDraft } from "@/lib/queries";

/** "Got it in a message?" — paste a forwarded WhatsApp/Instagram message and the form fills itself. */
export function MessageImport({ onDraft }: { onDraft: (draft: ShareDraft) => void }) {
  const [text, setText] = useState("");
  const draft = useShareDraft();
  return (
    <Disclosure title="Paste a message instead" hint="A WhatsApp or Instagram message, a caption, a link — we'll fill in the form">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          draft.mutate({ text }, { onSuccess: (d) => onDraft(d) });
        }}
      >
        <Label htmlFor="message-import">Message</Label>
        <Textarea
          id="message-import"
          rows={4}
          maxLength={SHARE_TEXT_MAX}
          placeholder="e.g. You have to watch Past Lives, it wrecked me in the best way https://letterboxd.com/film/past-lives/"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {draft.error ? <p className="text-sm text-destructive">{draft.error.message}</p> : null}
        <Button type="submit" variant="secondary" disabled={!text.trim() || draft.isPending}>
          <Sparkles className="h-4 w-4" aria-hidden />
          {draft.isPending ? "Reading…" : "Fill in from message"}
        </Button>
      </form>
    </Disclosure>
  );
}
