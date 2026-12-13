import { Heart, MessageCircle, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";
import { MAX_COMMENT_LENGTH } from "@shared/schemas";
import type { Comment, PickSocial } from "@shared/types";
import { MemberAvatar } from "@/components/member-avatar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, fieldErrors } from "@/lib/api";
import { nameOf, shortDate, timeAgo } from "@/lib/format";
import { useAddComment, useDeleteComment, useToggleLike } from "@/lib/queries";
import { cn } from "@/lib/utils";

const signInHref = (pickId: string, hash = "") => `/sign-in?redirect=${encodeURIComponent(`/p/${pickId}${hash}`)}`;

/** The heart: filled when the viewer likes it. Signed-out visitors are sent to sign in and back. */
export function LikeButton({
  pickId,
  viewer,
  social,
  signedIn,
}: {
  pickId: string;
  viewer: string | null;
  social: PickSocial | undefined;
  signedIn: boolean;
}) {
  const toggle = useToggleLike(pickId, viewer);
  if (!social) return <Skeleton className="h-10 w-20 rounded-full" />;
  if (!social.available) return null;

  const label = `${social.likes} ${social.likes === 1 ? "like" : "likes"}`;
  const content = (
    <>
      <Heart aria-hidden className={cn("transition-transform", social.liked && "fill-current")} />
      <span className="tabular-nums">{social.likes}</span>
    </>
  );
  const className = cn("rounded-full", social.liked && "border-accent text-accent hover:text-accent");

  if (!signedIn) {
    return (
      <Button asChild variant="outline" className={className}>
        <Link href={signInHref(pickId)} aria-label={`${label} — sign in to like`}>
          {content}
        </Link>
      </Button>
    );
  }
  return (
    <Button
      type="button"
      variant="outline"
      className={className}
      aria-pressed={social.liked}
      aria-label={social.liked ? `Unlike (${label})` : `Like (${label})`}
      disabled={!social.can_interact}
      title={social.can_interact ? undefined : "Drafts can't be liked"}
      onClick={() => toggle.mutate(!social.liked)}
    >
      {content}
    </Button>
  );
}

function DeleteCommentButton({ onDelete, pending }: { onDelete: () => void; pending: boolean }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Delete comment" className="h-8 w-8 shrink-0 text-muted-foreground" disabled={pending}>
          <Trash2 />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this comment?</AlertDialogTitle>
          <AlertDialogDescription>It's removed for everyone. This can't be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction onClick={onDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function CommentItem({ comment, onDelete, deleting }: { comment: Comment; onDelete: () => void; deleting: boolean }) {
  return (
    <li className={cn("flex gap-3 py-4", deleting && "opacity-50")}>
      <Link href={`/u/${comment.member.username}`} className="shrink-0 rounded-full" aria-label={nameOf(comment.member)}>
        <MemberAvatar member={comment.member} className="h-9 w-9 text-xs" />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2 text-sm">
          <Link href={`/u/${comment.member.username}`} className="truncate font-medium hover:text-accent">
            {nameOf(comment.member)}
          </Link>
          <time dateTime={comment.date_created} title={shortDate(comment.date_created)} className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {timeAgo(comment.date_created)}
          </time>
        </div>
        <p className="mt-1 whitespace-pre-line break-words text-[0.95rem] leading-relaxed text-foreground/90">{comment.body}</p>
      </div>
      {comment.can_delete ? <DeleteCommentButton onDelete={onDelete} pending={deleting} /> : null}
    </li>
  );
}

function CommentForm({ pickId, viewer }: { pickId: string; viewer: string | null }) {
  const add = useAddComment(pickId, viewer);
  const [body, setBody] = useState("");
  const error = add.error ? fieldErrors(add.error).body ?? (add.error instanceof ApiError ? add.error.message : "That didn't send. Try again.") : null;
  const trimmed = body.trim();
  const tooLong = body.length > MAX_COMMENT_LENGTH;

  return (
    <form
      className="mt-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!trimmed || tooLong || add.isPending) return;
        add.mutate({ body }, { onSuccess: () => setBody("") });
      }}
    >
      <label htmlFor="comment-body" className="sr-only">
        Add a comment
      </label>
      <Textarea
        id="comment-body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
        }}
        placeholder="Add a comment…"
        rows={2}
        maxLength={MAX_COMMENT_LENGTH + 200}
        aria-invalid={!!error || tooLong}
        aria-describedby={error ? "comment-error" : undefined}
        className="min-h-[72px] resize-y"
      />
      <div className="mt-2 flex items-center justify-between gap-3">
        <p id="comment-error" role={error ? "alert" : undefined} className={cn("text-sm", error || tooLong ? "text-destructive" : "text-muted-foreground")}>
          {error ?? (body.length > MAX_COMMENT_LENGTH - 100 ? <span className="tabular-nums">{body.length}/{MAX_COMMENT_LENGTH}</span> : null)}
        </p>
        <Button type="submit" size="sm" className="rounded-full" disabled={!trimmed || tooLong || add.isPending}>
          {add.isPending ? "Posting…" : "Post"}
        </Button>
      </div>
    </form>
  );
}

export function CommentsSkeleton() {
  return (
    <div aria-hidden className="divide-y divide-border">
      {[0, 1].map((i) => (
        <div key={i} className="flex gap-3 py-4">
          <Skeleton className="h-9 w-9 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-full max-w-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Comments under a pick: the list, then a box to add one (or a way to sign in). */
export function CommentsSection({
  pickId,
  viewer,
  social,
  signedIn,
  failed,
}: {
  pickId: string;
  viewer: string | null;
  social: PickSocial | undefined;
  signedIn: boolean;
  failed: boolean;
}) {
  const del = useDeleteComment(pickId, viewer);
  if (social && !social.available) return null;
  const count = social?.comments.length ?? 0;

  return (
    <section id="comments" aria-labelledby="comments-title" className="mt-10 max-w-2xl scroll-mt-24 border-t border-border pt-6 md:mt-14">
      <h2 id="comments-title" className="flex items-center gap-2 font-display text-2xl font-semibold tracking-tight">
        <MessageCircle aria-hidden className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
        Comments
        {social && count ? <span className="text-base font-normal text-muted-foreground tabular-nums">{count}</span> : null}
      </h2>

      {!social ? (
        failed ? <p className="mt-4 text-sm text-muted-foreground">Comments didn't load. Try again in a moment.</p> : <CommentsSkeleton />
      ) : (
        <>
          {count ? (
            <ul className="divide-y divide-border">
              {social.comments.map((c) => (
                <CommentItem key={c.id} comment={c} onDelete={() => del.mutate(c.id)} deleting={del.isPending && del.variables === c.id} />
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">No comments yet.{social.can_interact ? " Say what you think." : ""}</p>
          )}

          {social.can_interact ? (
            <CommentForm pickId={pickId} viewer={viewer} />
          ) : !signedIn ? (
            <p className="mt-4 text-sm">
              <Link href={signInHref(pickId, "#comments")} className="font-medium text-accent underline-offset-4 hover:underline">
                Sign in
              </Link>{" "}
              <span className="text-muted-foreground">to like and comment.</span>
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
