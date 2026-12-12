import { useMemo, useState } from "react";
import { useParams } from "wouter";
import { kindsHeadline } from "@shared/text";
import { EmptyState } from "@/components/empty-state";
import { MemberAvatar } from "@/components/member-avatar";
import { PickCard } from "@/components/pick-card";
import { PickListSkeleton, ProfileHeaderSkeleton } from "@/components/skeletons";
import { ApiError } from "@/lib/api";
import { nameOf } from "@/lib/format";
import { useProfile } from "@/lib/queries";
import { cn } from "@/lib/utils";
import NotFound from "./not-found";

/** The poster: arched portrait, the name set big, "2026 favourites", then "A film and a book". */
export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const profile = useProfile(username);
  const seasons = useMemo(
    () => Array.from(new Set((profile.data?.picks ?? []).map((p) => p.season))).sort((a, b) => b - a),
    [profile.data],
  );
  const [chosen, setChosen] = useState<number | null>(null);
  const season = chosen ?? seasons[0] ?? new Date().getFullYear();

  if (profile.error instanceof ApiError && profile.error.status === 404) return <NotFound />;

  const picks = (profile.data?.picks ?? []).filter((p) => p.season === season);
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
              <span className="tabular-nums">{season}</span> favourites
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
            {seasons.length > 1 ? (
              <div className="flex gap-1" role="tablist" aria-label="Season">
                {seasons.map((s) => (
                  <button
                    key={s}
                    role="tab"
                    aria-selected={s === season}
                    onClick={() => setChosen(s)}
                    className={cn("rounded-full px-3 py-1 text-sm font-semibold tabular-nums", s === season ? "bg-primary text-primary-foreground" : "hover:bg-muted")}
                  >
                    {s}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <div className="mt-8 space-y-4">
            {picks.length === 0 ? (
              <EmptyState title="Nothing shared yet">When {member ? nameOf(member) : "they"} share something, it shows up here.</EmptyState>
            ) : (
              picks.map((p, i) => <PickCard key={p.id} pick={p} index={i + 1} showMember={false} size="large" />)
            )}
          </div>
          <p className="mt-10 text-center font-display text-lg italic text-muted-foreground">
            {member ? `${nameOf(member)}'s ${season} picks · @${member.username}` : null}
          </p>
        </>
      )}
    </div>
  );
}
