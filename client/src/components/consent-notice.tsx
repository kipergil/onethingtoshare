import { useEffect, useState } from "react";
import { Cookie } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GA_ID, setConsent, storedConsent } from "@/lib/analytics";

export const OPEN_CONSENT_EVENT = "oburpedia:open-consent";

/** Asks once whether anonymous usage statistics may use cookies. Shown only when analytics is set up. */
export function ConsentNotice({ enabled = !!GA_ID }: { enabled?: boolean }) {
  const [open, setOpen] = useState(() => enabled && storedConsent() === null);
  useEffect(() => {
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_CONSENT_EVENT, reopen);
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, reopen);
  }, []);
  if (!enabled || !open) return null;
  const choose = (v: "granted" | "denied") => {
    setConsent(v);
    setOpen(false);
  };
  return (
    <div
      role="dialog"
      aria-label="Cookies"
      className="fixed inset-x-3 bottom-3 z-toast mx-auto max-w-lg rounded-2xl border bg-paper p-4 shadow-lg sm:bottom-5"
    >
      <div className="flex gap-3">
        <Cookie
          className="mt-0.5 size-5 shrink-0 text-muted-foreground"
          aria-hidden
        />
        <div className="space-y-3">
          <p className="text-sm">
            May we use cookies to count visits and see which features help? The
            statistics are anonymous: no names or emails, and nothing for
            advertising.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => choose("granted")}>
              Allow
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => choose("denied")}
            >
              No thanks
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
