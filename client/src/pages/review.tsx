import { ArrowRight, Check, Loader2, Shield, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { CHANGE_REQUEST_STATUSES, MEMBER_ROLES, MEMBER_ROLE_LABELS, type ChangeRequestStatus, type MemberRole } from "@shared/enums";
import type { ChangeRequest, StaffMember } from "@shared/types";
import { EmptyState } from "@/components/empty-state";
import { LoadMore } from "@/components/load-more";
import { MemberAvatar } from "@/components/member-avatar";
import { PickListSkeleton } from "@/components/skeletons";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { changedSince, fieldLabel, kindAfter, valueText } from "@/lib/change-format";
import { kindLabel, nameOf, timeAgo } from "@/lib/format";
import { isStaffRole } from "@/lib/permissions";
import { useChanges, useMe, useReviewChange, useSetRole, useStaffMembers } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { PageNav } from "@/components/page-nav";

const STATUS_LABELS: Record<ChangeRequestStatus, string> = { pending: "Waiting", approved: "Approved", rejected: "Rejected" };

function Tab({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      replace
      aria-current={on ? "page" : undefined}
      className={cn(
        "inline-flex min-h-8 items-center rounded-full border px-3 text-sm font-medium active:scale-[0.97]",
        on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-paper text-foreground/80 hover:border-foreground/40",
      )}
    >
      {children}
    </Link>
  );
}

function ChangeCard({ request }: { request: ChangeRequest }) {
  const review = useReviewChange();
  const [note, setNote] = useState("");
  const [noting, setNoting] = useState(false);
  const kind = kindAfter(request);
  const removal = request.type === "removal";
  const decide = (decision: "approve" | "reject") => review.mutate({ id: request.id, decision, ...(note.trim() ? { note: note.trim() } : {}) });
  const approveButton = (
    <Button className="rounded-full" variant={removal ? "destructive" : "default"} disabled={review.isPending} onClick={removal ? undefined : () => decide("approve")}>
      {review.isPending && review.variables?.decision === "approve" ? <Loader2 className="animate-spin" /> : removal ? <Trash2 aria-hidden /> : <Check aria-hidden />}{" "}
      {removal ? "Approve removal" : "Approve"}
    </Button>
  );
  return (
    <article className="rounded-lg border border-border bg-paper p-4 sm:p-5" aria-labelledby={`cr-${request.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <p className="label-caps flex flex-wrap items-center gap-2 text-muted-foreground">
            {removal ? <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-destructive">Removal request</span> : null}
            {request.pick ? kindLabel(request.pick.kind) : "Removed item"}
          </p>
          <h2 id={`cr-${request.id}`} className="mt-1 font-display text-xl font-semibold leading-tight tracking-tight">
            {request.pick ? (
              <Link href={`/p/${request.pick.id}`} className="hover:text-accent">
                {request.pick.title}
              </Link>
            ) : request.pick_title ? (
              <span className="text-muted-foreground line-through decoration-foreground/30">{request.pick_title}</span>
            ) : (
              "This item was deleted"
            )}
          </h2>
        </div>
        <p className="text-sm text-muted-foreground">
          <Link href={`/u/${request.member.username}`} className="font-medium text-foreground/80 hover:text-accent">
            {nameOf(request.member)}
          </Link>{" "}
          suggested · <time dateTime={request.date_created}>{timeAgo(request.date_created)}</time>
          {request.owner ? <> · on {nameOf(request.owner)}'s item</> : null}
        </p>
      </div>

      {removal ? (
        <p className="mt-3 text-sm text-foreground/80">
          <span className="font-semibold">Asked to remove it{request.message ? ", because:" : "."}</span>
        </p>
      ) : null}
      {request.message ? <blockquote className="mt-3 border-l-2 border-accent pl-3 text-sm italic text-foreground/80">{request.message}</blockquote> : null}

      {removal ? null : (
      <dl className="mt-4 divide-y divide-border/70 rounded-md border border-border/70">
        {request.changes.map((c) => (
          <div key={c.field} className="grid gap-1 px-3 py-2.5 text-sm sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-3">
            <dt className="label-caps self-start pt-0.5 text-muted-foreground">{fieldLabel(c.field, kind)}</dt>
            <dd className="min-w-0 space-y-1">
              <p className="break-words text-muted-foreground line-through decoration-foreground/30">{valueText(c.field, c.before, request.pick?.kind)}</p>
              <p className="flex min-w-0 items-start gap-1.5 break-words font-medium">
                <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-label="becomes" />
                <span className="min-w-0">{valueText(c.field, c.after, kind)}</span>
              </p>
              {request.status === "pending" && changedSince(c) ? (
                <p className="text-xs text-destructive">Changed since: now “{valueText(c.field, c.now, request.pick?.kind)}”</p>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
      )}

      {request.status !== "pending" ? (
        <p className="mt-3 text-sm text-muted-foreground">
          <span className={cn("font-semibold", request.status === "approved" ? "text-accent" : "text-foreground/80")}>{STATUS_LABELS[request.status]}</span>
          {request.reviewer ? <> by {nameOf(request.reviewer)}</> : null}
          {request.date_reviewed ? <> · <time dateTime={request.date_reviewed}>{timeAgo(request.date_reviewed)}</time></> : null}
          {request.review_note ? <> — “{request.review_note}”</> : null}
        </p>
      ) : request.can_review ? (
        <div className="mt-4 space-y-3">
          {noting ? (
            <Textarea aria-label="Note to the suggester" value={note} maxLength={500} rows={2} onChange={(e) => setNote(e.target.value)} placeholder="Optional — e.g. why it was rejected" />
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            {removal ? (
              <AlertDialog>
                <AlertDialogTrigger asChild>{approveButton}</AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Remove “{request.pick_title ?? "this item"}”?</AlertDialogTitle>
                    <AlertDialogDescription>It's deleted for everyone, with its photos, likes and comments. This can't be undone.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => decide("approve")} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                      Remove it
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : (
              approveButton
            )}
            <Button variant="outline" className="rounded-full" disabled={review.isPending} onClick={() => decide("reject")}>
              {review.isPending && review.variables?.decision === "reject" ? <Loader2 className="animate-spin" /> : <X aria-hidden />} {removal ? "Keep it" : "Reject"}
            </Button>
            {!noting ? (
              <button type="button" onClick={() => setNoting(true)} className="text-sm font-semibold text-accent underline-offset-4 hover:underline">
                Add a note
              </button>
            ) : null}
          </div>
          {review.error ? (
            <p className="text-sm text-destructive" role="alert">
              {review.error instanceof ApiError ? review.error.message : "That didn't work — try again"}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Waiting for the owner, an editor or an admin.</p>
      )}
    </article>
  );
}

function RoleRow({ member }: { member: StaffMember }) {
  const setRole = useSetRole();
  const [error, setError] = useState<string | null>(null);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <Link href={`/u/${member.username}`} className="flex min-w-0 items-center gap-2 hover:text-accent">
        <MemberAvatar member={member} className="h-8 w-8 text-xs" />
        <span className="truncate font-medium">{nameOf(member)}</span>
      </Link>
      <div className="flex items-center gap-2">
        {member.locked ? (
          <span className="inline-flex items-center gap-1 text-sm text-muted-foreground" title="Set with is_admin in Directus">
            <Shield className="h-4 w-4" aria-hidden /> Admin (Directus)
          </span>
        ) : (
          <select
            aria-label={`Role for ${nameOf(member)}`}
            value={member.role}
            disabled={setRole.isPending}
            onChange={(e) => {
              setError(null);
              setRole.mutate({ id: member.id, role: e.target.value as MemberRole }, { onError: (err) => setError(err instanceof ApiError ? err.message : "Couldn't change the role") });
            }}
            className="h-9 rounded-full border border-border bg-paper px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {MEMBER_ROLES.map((r) => (
              <option key={r} value={r}>
                {MEMBER_ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        )}
        {setRole.isPending ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden /> : null}
      </div>
      {error ? (
        <p className="w-full text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </li>
  );
}

/** Admins only: who's an editor or admin, and a search to give someone a role. */
function RolesPanel() {
  const [q, setQ] = useState("");
  const members = useStaffMembers(q, q.trim() === "");
  return (
    <section aria-labelledby="roles-title" className="mt-14 border-t border-foreground/25 pt-8">
      <h2 id="roles-title" className="font-display text-2xl font-semibold tracking-tight">
        People and roles
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Editors and admins review everyone's suggested changes. Only admins assign roles.</p>
      <Input className="mt-4 rounded-full" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find someone by username or name" aria-label="Find a member" />
      <p className="mt-3 label-caps text-muted-foreground">{q.trim() ? "Members found" : "Editors and admins"}</p>
      {members.isPending ? (
        <p className="mt-2 text-sm text-muted-foreground">Loading…</p>
      ) : members.isError ? (
        <p className="mt-2 text-sm text-destructive">Couldn't load members.</p>
      ) : members.data.members.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">No one matches.</p>
      ) : (
        <ul className={cn("mt-1 divide-y divide-border", members.isPlaceholderData && "opacity-60")}>
          {members.data.members.map((m) => (
            <RoleRow key={m.id} member={m} />
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * The review screen. Editors and admins see every suggested change; a member sees the ones on
 * their own items, and (under "Your suggestions") the ones they made. Admins also manage roles.
 */
export default function ReviewPage() {
  const me = useMe();
  const [path] = useLocation();
  const params = new URLSearchParams(useSearch());
  const scope = params.get("scope") === "mine" ? "mine" : "review";
  const wanted = params.get("status");
  const status: ChangeRequestStatus = (CHANGE_REQUEST_STATUSES as readonly string[]).includes(wanted ?? "") ? (wanted as ChangeRequestStatus) : "pending";
  const pick = params.get("pick") || undefined;
  const href = (next: { scope?: string; status?: string }) => {
    const p = new URLSearchParams();
    const s = next.scope ?? scope;
    const st = next.status ?? status;
    if (s !== "review") p.set("scope", s);
    if (st !== "pending") p.set("status", st);
    if (pick && next.scope === undefined) p.set("pick", pick);
    const qs = p.toString();
    return qs ? `${path}?${qs}` : path;
  };
  const list = useChanges(scope, status, !!me.data, pick);
  const requests = list.data?.pages.flatMap((p) => p.requests) ?? [];
  const total = list.data?.pages[0]?.total ?? 0;
  const staff = isStaffRole(me.data?.member);

  return (
    <div className="container max-w-3xl py-10 sm:py-14">
      <PageNav />
      <p className="label-caps text-muted-foreground">{staff ? `${me.data?.member.role === "admin" ? "Admin" : "Editor"} · review` : "Review"}</p>
      <h1 className="mt-2 font-display text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">Suggested changes</h1>
      <p className="mt-3 max-w-2xl text-foreground/80">
        {staff
          ? "Changes and removals people asked for on others' items. Approving applies a change straight away, or removes the item."
          : "Changes and removals people asked for on your items, and the ones you asked for on others'."}
      </p>

      <div className="mt-6 flex flex-wrap gap-1.5">
        <Tab href={href({ scope: "review" })} on={scope === "review"}>
          {staff ? "To review" : "On your items"}
        </Tab>
        <Tab href={href({ scope: "mine" })} on={scope === "mine"}>
          Your suggestions
        </Tab>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {CHANGE_REQUEST_STATUSES.map((s) => (
          <Tab key={s} href={href({ status: s })} on={status === s}>
            {STATUS_LABELS[s]}
          </Tab>
        ))}
      </div>
      {pick ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Showing one item only.{" "}
          <Link href={href({ scope })} className="font-semibold text-accent underline-offset-4 hover:underline">
            Show all
          </Link>
        </p>
      ) : null}

      <section className="mt-6 space-y-4" aria-busy={list.isPending} aria-live="polite">
        {!me.data || list.isPending ? (
          <PickListSkeleton count={2} />
        ) : list.isError ? (
          <EmptyState title="Couldn't load suggestions">Try again in a moment.</EmptyState>
        ) : list.data.pages[0]?.available === false ? (
          <EmptyState title="Not available yet">Suggested changes switch on once the latest update reaches the database.</EmptyState>
        ) : requests.length === 0 ? (
          <EmptyState title={status === "pending" ? "Nothing waiting" : `Nothing ${STATUS_LABELS[status].toLowerCase()} yet`}>
            {scope === "mine" ? "Use “Suggest a change” on someone's item to fix or add something." : "Suggested changes show up here."}
          </EmptyState>
        ) : (
          <>
            <p className="text-sm font-semibold tabular-nums text-foreground/80" role="status">
              {total} {total === 1 ? "suggestion" : "suggestions"}
            </p>
            {requests.map((r) => (
              <ChangeCard key={r.id} request={r} />
            ))}
            <LoadMore hasMore={Boolean(list.hasNextPage)} loading={list.isFetchingNextPage} onMore={() => list.fetchNextPage()} />
          </>
        )}
      </section>

      {me.data?.member.role === "admin" ? <RolesPanel /> : null}
    </div>
  );
}
