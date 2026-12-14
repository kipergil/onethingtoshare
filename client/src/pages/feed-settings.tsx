import { ArrowLeft, Check } from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";
import { PAGE_BODY, PageHeader } from "@/components/page-header";
import { FeedCustomizer } from "@/components/feed-customizer";
import { FormSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { useMe, useUpdateProfile } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { PageNav } from "@/components/page-nav";

/** /feed-settings — which types (and tags) the member's home feed shows. */
export default function FeedSettingsPage() {
  const me = useMe();
  const update = useUpdateProfile();
  const [saved, setSaved] = useState(false);
  const [round, setRound] = useState(0);

  return (
    <div className="container py-10 sm:py-14">
      <PageNav />
      <Button asChild variant="ghost" size="sm" className="-ml-3 mb-4 rounded-full text-muted-foreground">
        <Link href="/">
          <ArrowLeft aria-hidden /> Feed
        </Link>
      </Button>
      <PageHeader
        eyebrow="Settings"
        title="Your feed"
        description={<p>Choose what your home feed shows. Everything else stays one tap away in the filters.</p>}
      />

      <div className={cn(PAGE_BODY, "mt-8")}>
        {!me.data ? (
          <FormSkeleton />
        ) : (
          <FeedCustomizer
            key={round}
            saved={me.data.member.feed_filters}
            saving={update.isPending}
            error={update.error?.message}
            onClose={() => setRound((r) => r + 1)}
            closeLabel="Undo changes"
            onSave={(entries) =>
              update.mutate(
                { feed_filters: entries },
                {
                  onSuccess: () => {
                    setSaved(true);
                    setRound((r) => r + 1);
                  },
                },
              )
            }
          />
        )}
      </div>
      {saved ? (
        <p className="mt-4 flex flex-wrap items-center gap-2 text-sm" role="status">
          <Check className="h-4 w-4 text-accent" aria-hidden /> Saved.
          <Link href="/" className="font-semibold text-accent underline-offset-4 hover:underline">
            See your feed
          </Link>
        </p>
      ) : null}
    </div>
  );
}
