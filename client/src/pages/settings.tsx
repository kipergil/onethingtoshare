import { Loader2, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";
import type { Me } from "@shared/types";
import { PAGE_BODY, PageHeader } from "@/components/page-header";
import { Disclosure } from "@/components/disclosure";
import { FormSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, fieldErrors } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useMe, useUpdateProfile } from "@/lib/queries";
import { PageNav } from "@/components/page-nav";

function ProfileForm({ member }: { member: Me }) {
  const update = useUpdateProfile();
  const [display, setDisplay] = useState(member.display_name ?? "");
  const [username, setUsername] = useState(member.username);
  const [bio, setBio] = useState(member.bio ?? "");
  const [email, setEmail] = useState(member.email ?? "");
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
        if (email.trim() !== (member.email ?? "")) patch.email = email.trim();
        if (Object.keys(patch).length) update.mutate(patch);
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="display_name">Name</Label>
        <Input id="display_name" value={display} maxLength={80} onChange={(e) => setDisplay(e.target.value)} />
        {errors.display_name ? <p className="text-sm text-destructive">{errors.display_name}</p> : null}
      </div>
      {member.email !== undefined ? (
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            maxLength={254}
            placeholder="you@example.com"
            aria-describedby="email-hint"
            onChange={(e) => setEmail(e.target.value)}
          />
          <p id="email-hint" className="text-xs text-muted-foreground">Private — only you can see it. Leave empty to remove it.</p>
          {errors.email ? <p className="text-sm text-destructive">{errors.email}</p> : null}
        </div>
      ) : null}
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

export default function SettingsPage() {
  const me = useMe();
  return (
    <div className="container py-10 sm:py-14">
      <PageNav />
      <PageHeader eyebrow="Settings" title="Your profile" />
      <div className={cn(PAGE_BODY, "mt-8 space-y-8")}>
        {!me.data ? (
          <FormSkeleton />
        ) : (
          <ProfileForm member={me.data.member} />
        )}
        <Link
          href="/feed-settings"
          className="flex items-center justify-between gap-4 rounded-lg border border-border bg-paper px-4 py-3 hover:bg-muted/60 active:scale-[0.99]"
        >
          <span>
            <span className="block text-sm font-semibold">Customize your feed</span>
            <span className="block text-xs text-muted-foreground">Choose which types and tags your home feed shows</span>
          </span>
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
