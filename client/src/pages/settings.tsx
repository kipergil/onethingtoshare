import { CreditCard, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { Link, useSearch } from "wouter";
import type { Me } from "@shared/types";
import { Disclosure } from "@/components/disclosure";
import { FormSkeleton } from "@/components/skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, fieldErrors } from "@/lib/api";
import { useBillingRedirect, useConfig, useMe, useUpdateProfile } from "@/lib/queries";

function ProfileForm({ member }: { member: Me }) {
  const update = useUpdateProfile();
  const [display, setDisplay] = useState(member.display_name ?? "");
  const [username, setUsername] = useState(member.username);
  const [bio, setBio] = useState(member.bio ?? "");
  const errors = fieldErrors(update.error);
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        // Only what changed: an untouched field stays absent from the update.
        const patch: Record<string, string> = {};
        if (display !== (member.display_name ?? "")) patch.display_name = display;
        if (username !== member.username) patch.username = username;
        if (bio !== (member.bio ?? "")) patch.bio = bio;
        if (Object.keys(patch).length) update.mutate(patch);
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="display_name">Name</Label>
        <Input id="display_name" value={display} maxLength={80} onChange={(e) => setDisplay(e.target.value)} />
        {errors.display_name ? <p className="text-sm text-destructive">{errors.display_name}</p> : null}
      </div>
      <Disclosure title="Username and bio" hint={`Your profile lives at /u/${member.username}`}>
        <div className="space-y-2">
          <Label htmlFor="username">Username</Label>
          <Input id="username" value={username} maxLength={30} onChange={(e) => setUsername(e.target.value.toLowerCase())} />
          {errors.username ? <p className="text-sm text-destructive">{errors.username}</p> : null}
        </div>
        {member.bio !== undefined ? (
          <div className="space-y-2">
            <Label htmlFor="bio">Bio</Label>
            <Textarea id="bio" value={bio} maxLength={280} rows={3} onChange={(e) => setBio(e.target.value)} />
          </div>
        ) : null}
      </Disclosure>
      {update.error instanceof ApiError && !Object.keys(errors).length ? (
        <p className="text-sm text-destructive" role="alert">{update.error.message}</p>
      ) : null}
      {update.isSuccess ? <p className="text-sm text-muted-foreground" role="status">Saved.</p> : null}
      <Button type="submit" disabled={update.isPending}>
        {update.isPending ? <Loader2 className="animate-spin" /> : null} Save
      </Button>
    </form>
  );
}

function PlanCard({ member }: { member: Me }) {
  const config = useConfig();
  const checkout = useBillingRedirect("checkout");
  const portal = useBillingRedirect("portal");
  const plus = member.tier === "plus";
  return (
    <div className="rounded-xl bg-card p-6">
      <div className="flex items-center justify-between">
        <h2 className="label-caps">Plan</h2>
        <Badge variant={plus ? "default" : "secondary"} className="rounded-full">{plus ? "Plus" : "Free"}</Badge>
      </div>
      <p className="mt-3 text-foreground/85">
        {plus ? "Up to five picks per kind each season, and private drafts." : "One pick per kind each season — the whole idea."}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {!plus && config.data?.billingEnabled ? (
          <Button onClick={() => checkout.mutate()} disabled={checkout.isPending}>
            {checkout.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />} Upgrade to Plus
          </Button>
        ) : null}
        {!plus && config.data && !config.data.billingEnabled ? <p className="text-sm text-muted-foreground">Upgrades open soon.</p> : null}
        {member.has_billing && config.data?.billingEnabled ? (
          <Button variant="outline" onClick={() => portal.mutate()} disabled={portal.isPending}>
            <CreditCard /> Manage billing
          </Button>
        ) : null}
        <Button asChild variant="link">
          <Link href="/pricing">Compare plans</Link>
        </Button>
      </div>
      {checkout.error || portal.error ? (
        <p className="mt-3 text-sm text-destructive" role="alert">{(checkout.error ?? portal.error)!.message}</p>
      ) : null}
    </div>
  );
}

export default function SettingsPage() {
  const me = useMe();
  const search = new URLSearchParams(useSearch());
  return (
    <div className="container max-w-2xl py-10 sm:py-14">
      <p className="label-caps text-muted-foreground">Settings</p>
      <h1 className="mt-2 font-display text-5xl font-semibold tracking-tight">Profile & plan</h1>
      {search.get("billing") === "success" ? (
        <p className="mt-6 rounded-lg bg-accent/10 px-4 py-3 text-sm" role="status">
          Thanks! Your plan updates as soon as Stripe confirms the payment — usually within seconds.
        </p>
      ) : null}
      <div className="mt-8 space-y-8">
        {!me.data ? (
          <FormSkeleton />
        ) : (
          <>
            <PlanCard member={me.data.member} />
            <ProfileForm member={me.data.member} />
          </>
        )}
      </div>
    </div>
  );
}
