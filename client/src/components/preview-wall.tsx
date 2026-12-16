import { useEffect } from "react";
import { track } from "@/lib/analytics";
import { Lock } from "lucide-react";
import { Link } from "wouter";
import { remainingAfterPreview } from "@shared/preview";
import { Button } from "@/components/ui/button";
import { useSignInHref } from "@/lib/sign-in";

/**
 * The end of what a signed-out visitor can see: how many more there are, and the way in.
 * Shown only when there is something left to see.
 */
export function PreviewWall({ total, shown, noun = "items", className }: { total: number | undefined; shown: number; noun?: string; className?: string }) {
  const signIn = useSignInHref();
  const join = useSignInHref("sign-up");
  const remaining = remainingAfterPreview(total, shown);
  useEffect(() => {
    if (remaining > 0) track("preview_wall", { where: location.pathname, noun, hidden: remaining });
  }, [remaining > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  if (remaining === 0) return null;
  return (
    <section aria-labelledby="preview-wall-title" className={`mx-auto mt-10 max-w-xl rounded-2xl border border-border bg-paper p-6 text-center shadow-sm ${className ?? ""}`}>
      <span className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-muted">
        <Lock className="h-4 w-4 text-muted-foreground" aria-hidden />
      </span>
      <h2 id="preview-wall-title" className="mt-3 font-display text-2xl">
        <span className="tabular-nums">{remaining.toLocaleString("en-GB")}</span> more {noun} to see
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        You've seen the first <span className="tabular-nums">{shown}</span> of <span className="tabular-nums">{(total ?? shown).toLocaleString("en-GB")}</span>.
        Sign in or join for free to see them all, save favorites and share your own.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button asChild className="rounded-full">
          <Link href={join} onClick={() => track("preview_wall_click", { action: "join", where: location.pathname })}>
            Join for free
          </Link>
        </Button>
        <Button asChild variant="outline" className="rounded-full">
          <Link href={signIn} onClick={() => track("preview_wall_click", { action: "sign_in", where: location.pathname })}>
            Sign in
          </Link>
        </Button>
      </div>
    </section>
  );
}
