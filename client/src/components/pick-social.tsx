import { MessageCircle, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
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
import { useAddComment, useDeleteComment, useReact } from "@/lib/queries";
import { cn } from "@/lib/utils";

const signInHref = (pickId: string, hash = "") => `/sign-in?redirect=${encodeURIComponent(`/p/${pickId}${hash}`)}`;

/**
 * Like or dislike, with both totals and the split between them. One excludes the other.
 * A like also saves the pick to the member's favorites. Signed-out visitors are sent to sign in and back.
 */
export function ReactionPanel({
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
  const react = useReact(pickId, viewer);
  if (!social) return <Skeleton className="mt-8 h-32 w-full rounded-xl" />;
  if (!social.available) return null;

  const dislikesOn = social.dislikes_available;
  const total = social.likes + (dislikesOn ? social.dislikes : 0);
  const share = total ? Math.round((social.likes / total) * 100) : 0;
  const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

  const options = [
    { reaction: "like" as const, icon: ThumbsUp, word: "Like", count: social.likes, on: social.liked, noun: "like" },
    ...(dislikesOn ? [{ reaction: "dislike" as const, icon: ThumbsDown, word: "Dislike", count: social.dislikes, on: social.disliked, noun: "dislike" }] : []),
  ];

  return (
    <section aria-labelledby="reactions-title" className="mt-8 rounded-xl border border-border bg-paper p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="reactions-title" className="font-display text-xl font-semibold tracking-tight">
          What did you think?
        </h2>
        <p className="text-sm text-muted-foreground tabular-nums">{total ? `${plural(total, "vote")} · ${share}% liked it` : "No votes yet — be the first"}</p>
      </div>

      <div className={cn("mt-4 grid gap-2", options.length > 1 && "grid-cols-2")}>
        {options.map(({ reaction, icon: Icon, word, count, on, noun }) => {
          const label = `${word} (${plural(count, noun)})`;
          const className = cn(
            "h-auto min-h-14 justify-between rounded-lg px-4 py-3 text-base",
            on && reaction === "like" && "border-accent bg-accent/10 text-accent hover:bg-accent/15 hover:text-accent",
            on && reaction === "dislike" && "border-foreground/60 bg-muted text-foreground hover:bg-muted",
          );
          const content = (
            <>
              <span className="flex items-center gap-2 font-semibold">
                <Icon aria-hidden className={cn("h-5 w-5", on && "fill-current")} />
                {on ? (reaction === "like" ? "Liked" : "Disliked") : word}
              </span>
              <span className="font-display text-2xl font-semibold tabular-nums">{count}</span>
            </>
          );
          if (!signedIn) {
            return (
              <Button key={reaction} asChild variant="outline" className={className}>
                <Link href={signInHref(pickId)} aria-label={`${label} — sign in to vote`}>
                  {content}
                </Link>
              </Button>
            );
          }
          return (
            <Button
              key={reaction}
              type="button"
              variant="outline"
              className={className}
              aria-pressed={on}
              aria-label={on ? `Take back your ${noun} (${plural(count, noun)})` : label}
              disabled={!social.can_interact}
              title={social.can_interact ? undefined : "Drafts can't be voted on"}
              onClick={() => react.mutate({ reaction, on: !on })}
            >
              {content}
            </Button>
          );
        })}
      </div>

      {total ? (
        <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="h-full bg-accent transition-[width]" style={{ width: `${share}%` }} />
        </div>
      ) : null}
      <p className="mt-3 text-xs text-muted-foreground">
        {react.isError ? (
          <span className="text-destructive" role="alert">
            {react.error instanceof ApiError ? react.error.message : "That didn't save — try again"}
          </span>
        ) : (
          "Liking saves it to your favorites."
        )}
      </p>
    </section>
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
  className,
}: {
  pickId: string;
  viewer: string | null;
  social: PickSocial | undefined;
  signedIn: boolean;
  failed: boolean;
  /** Replaces the default spacing (e.g. under the picture on wide screens). */
  className?: string;
}) {
  const del = useDeleteComment(pickId, viewer);
  if (social && !social.available) return null;
  const count = social?.comments.length ?? 0;

  return (
    <section id="comments" aria-labelledby="comments-title" className={cn("max-w-2xl scroll-mt-24 border-t border-border pt-6", className ?? "mt-10 md:mt-14")}>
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
