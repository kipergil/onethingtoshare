import { Flag, Loader2 } from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, fieldErrors } from "@/lib/api";
import { useRequestRemoval } from "@/lib/queries";

/**
 * Ask for someone else's pick to be removed, with a short reason. It goes through the same review
 * as a suggested change: the owner, an editor or an admin approves (the pick is deleted) or rejects it.
 */
export function RequestRemoval({ pickId, signedIn }: { pickId: string; signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [sent, setSent] = useState(false);
  const send = useRequestRemoval(pickId);
  const trigger = (
    <>
      <Flag aria-hidden /> Request removal
    </>
  );
  if (!signedIn) {
    return (
      <Button asChild variant="ghost" className="rounded-full text-muted-foreground">
        <Link href={`/sign-in?redirect=${encodeURIComponent(`/p/${pickId}`)}`}>{trigger}</Link>
      </Button>
    );
  }
  const error = send.error ? fieldErrors(send.error).message ?? (send.error instanceof ApiError ? send.error.message : "That didn't send — try again") : null;
  const tooShort = reason.trim().length < 3;
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          send.reset();
          if (sent) setReason("");
        }
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="ghost" className="rounded-full text-muted-foreground">
          {trigger}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        {sent ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>Sent for review</AlertDialogTitle>
              <AlertDialogDescription>
                The person who shared it, an editor or an admin will look at it. You'll find it under{" "}
                <Link href="/review?scope=mine" className="font-semibold text-accent underline-offset-4 hover:underline">
                  Your suggestions
                </Link>
                .
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Close</AlertDialogCancel>
            </AlertDialogFooter>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (tooShort || send.isPending) return;
              send.mutate({ message: reason }, { onSuccess: () => setSent(true) });
            }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>Ask for this to be removed?</AlertDialogTitle>
              <AlertDialogDescription>
                Say briefly why — for example, it's closed, a duplicate or spam. It's removed only once the person who shared it, an editor or an admin
                agrees.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <Textarea
              className="mt-4"
              aria-label="Why should it be removed?"
              placeholder="Why should it be removed?"
              value={reason}
              maxLength={500}
              rows={3}
              onChange={(e) => setReason(e.target.value)}
              autoFocus
            />
            {error ? (
              <p className="mt-2 text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}
            <AlertDialogFooter className="mt-4">
              <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
              <Button type="submit" disabled={tooShort || send.isPending}>
                {send.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null} Send for review
              </Button>
            </AlertDialogFooter>
          </form>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
