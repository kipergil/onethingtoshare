import { useParams } from "wouter";
import { kindsHeadline } from "@shared/text";
import { EmptyState } from "@/components/empty-state";
import { MemberAvatar } from "@/components/member-avatar";
import { PICK_GRID, PickCard } from "@/components/pick-card";
import { PickListSkeleton, ProfileHeaderSkeleton } from "@/components/skeletons";
import { ApiError } from "@/lib/api";
import { nameOf } from "@/lib/format";
import { useProfile } from "@/lib/queries";
import NotFound from "./not-found";

/** The poster: arched portrait, the name set big, "Favourites", then "A film and a book". */
export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const profile = useProfile(username);
  if (profile.error instanceof ApiError && profile.error.status === 404) return <NotFound />;

  const picks = profile.data?.picks ?? [];
  const member = profile.data?.member;

  return (
    <div className="container max-w-4xl py-10 sm:py-14">
      {!member ? (
        <ProfileHeaderSkeleton />
      ) : (
        <header className="flex flex-col gap-6 sm:flex-row sm:items-end sm:gap-10">
          <MemberAvatar member={member} shape="arch" className="aspect-[4/5] w-40 text-5xl sm:w-56" />
          <div className="min-w-0">
            <h1 className="break-words font-sans text-5xl font-extrabold leading-[0.92] tracking-tight sm:text-7xl">{nameOf(member)}</h1>
            <p className="mt-3 text-xl text-foreground/85 sm:text-2xl">
              Favourites{picks.length ? <span className="tabular-nums"> · {picks.length}</span> : null}
            </p>
            {member.bio ? <p className="mt-3 max-w-prose text-muted-foreground">{member.bio}</p> : null}
          </div>
        </header>
      )}

      <hr className="my-8 border-foreground/25" />

      {profile.isLoading ? (
        <PickListSkeleton count={2} />
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-4xl font-semibold leading-none tracking-tight sm:text-6xl">{kindsHeadline(picks.map((p) => p.kind))}</h2>
          </div>
          <div className="mt-8">
            {picks.length === 0 ? (
              <EmptyState title="Nothing shared yet">When {member ? nameOf(member) : "they"} share something, it shows up here.</EmptyState>
            ) : (
              <div className={PICK_GRID}>
                {picks.map((p) => (
                  <PickCard key={p.id} pick={p} showMember={false} />
                ))}
              </div>
            )}
          </div>
          <p className="mt-10 text-center font-display text-lg italic text-muted-foreground">
            {member ? `${nameOf(member)}'s picks · @${member.username}` : null}
          </p>
        </>
      )}
    </div>
  );
}
