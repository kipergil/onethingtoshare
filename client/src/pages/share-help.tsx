import { Check, Copy, Laptop, Smartphone } from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";
import { PAGE_BODY, PageHeader } from "@/components/page-header";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PageNav } from "@/components/page-nav";

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-stretch gap-2">
      <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-md border border-border bg-muted/50 px-3 py-2 text-xs">
        {value}
      </code>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        aria-label={`Copy ${label}`}
        onClick={() => {
          void navigator.clipboard?.writeText(value).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
      >
        {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

function Steps({ children }: { children: React.ReactNode }) {
  return <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-relaxed">{children}</ol>;
}

/** How to send a WhatsApp/Instagram message straight into the app from a phone or a computer. */
export default function ShareHelpPage() {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const shortcutUrl = `${origin}/share?text=`;
  const bookmarklet = `javascript:location.href='${origin}/share?url='+encodeURIComponent(location.href)+'&title='+encodeURIComponent(document.title)`;

  return (
    <div className="container py-10 sm:py-14">
      <PageNav />
      <PageHeader
        eyebrow="Share from anywhere"
        title="Forward it, and it's filled in"
        description={
          <p>
            Send a WhatsApp message, an Instagram post or any link to One Thing to Share. We read the link's page and
            the message, fill in the kind, title, maker and why it's worth sharing, and you check it before it's posted.
          </p>
        }
      />

      <div className={PAGE_BODY}>
      <section className="mt-10 rounded-xl bg-card p-6">
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <Smartphone className="h-5 w-5" aria-hidden /> Android
        </h2>
        <Steps>
          <li>Open this site in Chrome and choose <strong>⋮ → Add to Home screen</strong> (or <strong>Install app</strong>).</li>
          <li>
            In WhatsApp, long-press a message and tap <strong>Share</strong>. In Instagram, tap <strong>Share → Share to…</strong>
          </li>
          <li>
            Pick <strong>One Thing to Share</strong>. The form opens already filled in.
          </li>
        </Steps>
      </section>

      <section className="mt-6 rounded-xl bg-card p-6">
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <Smartphone className="h-5 w-5" aria-hidden /> iPhone (Shortcuts app)
        </h2>
        <Steps>
          <li>Open the <strong>Shortcuts</strong> app and tap <strong>+</strong> to make a new shortcut. Name it “One Thing to Share”.</li>
          <li>
            Tap the <strong>ⓘ</strong> button, turn on <strong>Show in Share Sheet</strong>, and set it to receive{" "}
            <strong>Text</strong> and <strong>URLs</strong>.
          </li>
          <li>
            Add the action <strong>URL Encode</strong> (it encodes <em>Shortcut Input</em>).
          </li>
          <li>
            Add <strong>Open URLs</strong> and set the address to this, followed by the <em>URL Encoded Text</em> variable:
            <div className="mt-2">
              <CopyField label="shortcut address" value={shortcutUrl} />
            </div>
          </li>
          <li>
            Now in WhatsApp, long-press a message → <strong>Forward</strong> → <strong>Share</strong> (the arrow) → <strong>One Thing to Share</strong>.
            In Instagram: <strong>Share → More</strong> → <strong>One Thing to Share</strong>.
          </li>
        </Steps>
      </section>

      <section className="mt-6 rounded-xl bg-card p-6">
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <Laptop className="h-5 w-5" aria-hidden /> On a computer
        </h2>
        <Steps>
          <li>
            Make a new bookmark and paste this as its address. Clicking it on any page shares that page:
            <div className="mt-2">
              <CopyField label="bookmarklet" value={bookmarklet} />
            </div>
          </li>
          <li>
            Or paste a message on the{" "}
            <Link href="/new" className="underline underline-offset-4">
              share page
            </Link>{" "}
            under <strong>Paste a message instead</strong>.
          </li>
        </Steps>
      </section>
      </div>
    </div>
  );
}
