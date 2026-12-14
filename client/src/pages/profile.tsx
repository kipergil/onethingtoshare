import { useAuth } from "@clerk/react";
import { Pencil, Star } from "lucide-react";
import { Link, useParams } from "wouter";
import { firstName } from "@/components/my-one";
import { sharedHeadline } from "@shared/text";
import { EmptyState } from "@/components/empty-state";
import { LoadMore } from "@/components/load-more";
import { MemberAvatar } from "@/components/member-avatar";
import { PICK_GRID, PickCard } from "@/components/pick-card";
import { PickListSkeleton, ProfileHeaderSkeleton } from "@/components/skeletons";
import { ApiError } from "@/lib/api";
import { nameOf } from "@/lib/format";
import { useMe, useProfile } from "@/lib/queries";
import { PageNav } from "@/components/page-nav";
import { Button } from "@/components/ui/button";
import NotFound from "./not-found";

/** The poster: arched portrait, the name set big, then how many things they've passed on. */
export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const profile = useProfile(username);
  const { isSignedIn } = useAuth();
  const me = useMe(!!isSignedIn);
  if (profile.error instanceof ApiError && profile.error.status === 404) return <NotFound />;

  const pages = profile.data?.pages ?? [];
  const first = pages[0];
  const member = first?.member;
  const total = first?.total ?? 0;
  // Their ones lead the page (sent once, with page 1); everything else follows, a page at a time.
  const ones = first?.ones ?? [];
  const rest = pages.flatMap((p) => p.picks).filter((p) => !p.my_one?.length);

  return (
    <div className="container py-10 sm:py-14">
      <PageNav />
      {!member ? (
        <ProfileHeaderSkeleton />
      ) : (
        <header className="flex flex-col items-center gap-6 text-center">
          <MemberAvatar member={member} shape="arch" className="aspect-[4/5] w-40 text-5xl sm:w-48" />
          <div className="flex min-w-0 max-w-3xl flex-col items-center">
            <h1 className="break-words font-sans text-5xl font-extrabold leading-[0.92] tracking-tight sm:text-7xl">{nameOf(member)}</h1>
            <p className="mt-3 text-xl text-foreground/85 sm:text-2xl">
              Shared{total ? <span className="tabular-nums"> · {total.toLocaleString("en-GB")}</span> : null}
            </p>
            {member.bio ? <p className="mt-3 max-w-prose text-muted-foreground [text-wrap:pretty]">{member.bio}</p> : null}
            {me.data?.member.username === member.username ? (
              <Button asChild variant="outline" size="sm" className="mt-4 rounded-full">
                <Link href="/settings">
                  <Pencil aria-hidden /> Edit profile
                </Link>
              </Button>
            ) : null}
          </div>
        </header>
      )}

      <hr className="my-8 border-foreground/25" />

      {profile.isLoading ? (
        <PickListSkeleton count={2} />
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-4xl font-semibold leading-none tracking-tight sm:text-6xl">{sharedHeadline(total)}</h2>
          </div>
          <div className="mt-8">
            {total === 0 ? (
              <EmptyState title="Nothing shared yet">When {member ? nameOf(member) : "they"} share something, it shows up here.</EmptyState>
            ) : (
              <>
                {ones.length ? (
                  <section aria-labelledby="their-ones" className="mb-10">
                    <h3 id="their-ones" className="flex items-center gap-2 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                      <Star className="h-6 w-6 fill-accent text-accent" aria-hidden />
                      {member ? `${firstName(member)}'s ones` : "Their ones"}
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">The ones they'd pick above all others.</p>
                    <div className={`mt-4 ${PICK_GRID}`}>
                      {ones.map((p) => (
                        <PickCard key={p.id} pick={p} showMember={false} />
                      ))}
                    </div>
                  </section>
                ) : null}
                {rest.length ? (
                  <section aria-label="Everything else">
                    {ones.length ? <h3 className="mb-4 font-display text-2xl font-semibold tracking-tight">Everything else they've shared</h3> : null}
                    <div className={PICK_GRID}>
                      {rest.map((p) => (
                        <PickCard key={p.id} pick={p} showMember={false} />
                      ))}
                    </div>
                    <LoadMore hasMore={Boolean(profile.hasNextPage)} loading={profile.isFetchingNextPage} onMore={() => profile.fetchNextPage()} />
                  </section>
                ) : null}
              </>
            )}
          </div>
          <p className="mt-10 text-center font-display text-lg italic text-muted-foreground">
            {member ? `${nameOf(member)}'s picks` : null}
          </p>
        </>
      )}
    </div>
  );
}
