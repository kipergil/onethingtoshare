import { Show } from "@clerk/react";
import { useEffect } from "react";
import {
  ArrowRight,
  Camera,
  ClipboardPaste,
  FileLock2,
  Heart,
  ImageIcon,
  MessageCircle,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tags,
  UserRound,
  Layers,
  ShieldCheck,
} from "lucide-react";
import { Link } from "wouter";
import { PICK_KINDS } from "@shared/enums";
import { MAX_CATEGORIES_PER_PICK } from "@shared/categories";
import { MAX_IMAGES_PER_PICK } from "@shared/images";
import { PageHeader } from "@/components/page-header";
import { KindIcon } from "@/components/kind-icon";
import { Button } from "@/components/ui/button";
import { kindPlural } from "@/lib/format";
import { useNewPickHref } from "@/lib/new-pick-href";
import { PageNav } from "@/components/page-nav";

const STEPS: Array<{ title: string; body: React.ReactNode }> = [
  {
    title: "Think of the one you'd vouch for",
    body: "Not a list of ten. The one you'd mention first if a friend asked — the thing you keep recommending, buying again or going back to.",
  },
  {
    title: "Add it the quick way",
    body: "Paste a link, a forwarded message or a caption, or add a photo or screenshot. The app reads it and fills in the type, the title, who made it, tags and a cover for you.",
  },
  {
    title: "Say why, then share",
    body: "Check the details, add a line or two on why it's worth it, and share. Keep it as a private draft if you're not ready yet.",
  },
  {
    title: "Discover what others rate",
    body: "Browse the feed, filter by type and tag, like what catches your eye and ask questions in the comments.",
  },
];

const FEATURES: Array<{
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  body: React.ReactNode;
}> = [
  {
    icon: ClipboardPaste,
    title: "Paste anything",
    body: "A link, a WhatsApp message, an Instagram caption — paste it in the box or tap Paste from clipboard.",
  },
  {
    icon: Camera,
    title: "Photos and screenshots",
    body: `Snap the thing itself and it becomes the cover. Share a screenshot and only its details are read, then it's thrown away. Up to ${MAX_IMAGES_PER_PICK} photos per item.`,
  },
  {
    icon: Sparkles,
    title: "Filled in for you",
    body: "Claude reads what you shared and suggests the type, title, maker and tags. You always check them before anything is published.",
  },
  {
    icon: ImageIcon,
    title: "Covers found automatically",
    body: "No picture? A matching cover is looked up in public catalogues — and left out when there's no clear match, rather than guessed.",
  },
  {
    icon: Tags,
    title: "Tags for every type",
    body: `Genres for screen and sound, aisles for groceries, cuisines for recipes and more. Up to ${MAX_CATEGORIES_PER_PICK} per item.`,
  },
  {
    icon: SlidersHorizontal,
    title: "Your feed, your way",
    body: "Choose which types — and even which tags — your home feed shows. Your choice follows you to every device.",
  },
  {
    icon: Layers,
    title: "Discover mode",
    body: "Swipe through other people's things one at a time: right to like, left to skip. Skipped things don't come back, and undo is one tap away.",
  },
  {
    icon: Heart,
    title: "Likes and favorites",
    body: "Like an item to say thanks; everything you like is kept on your My favorites page for later.",
  },
  {
    icon: MessageCircle,
    title: "Comments",
    body: "Ask what makes it special, or add your own experience. Comment authors and item owners can remove comments.",
  },
  {
    icon: UserRound,
    title: "Your own page",
    body: "Everything you've shared lives on your profile, ready to send to anyone who asks for a recommendation.",
  },
  {
    icon: Smartphone,
    title: "Share from your phone",
    body: (
      <>
        Add the app to your home screen and send things to it from WhatsApp,
        Instagram or any app's share menu.{" "}
        <Link
          href="/share-help"
          className="font-semibold text-accent underline-offset-4 hover:underline"
        >
          Set it up
        </Link>
      </>
    ),
  },
  {
    icon: FileLock2,
    title: "Drafts stay private",
    body: "A draft is visible only to you until you publish it. Edit or delete anything you've shared from My things.",
  },
  {
    icon: Search,
    title: "Find the original",
    body: "Every item keeps its link, so one tap takes you to the page, shop or map it came from.",
  },
];

const FAQ: Array<{ q: string; a: string }> = [
  {
    q: "Is it free?",
    a: "Yes. Every feature is free for everyone, with no limits on what you share.",
  },
  {
    q: "What can I share?",
    a: "Anything you'd genuinely recommend that fits one of the types — from something to watch, read or listen to, to a place, a service, a product, a recipe or something to wear.",
  },
  {
    q: "Who can see what I share?",
    a: "Published items are public, so anyone with the link can see them. Drafts are only visible to you.",
  },
  {
    q: "Can I change my mind?",
    a: "Of course. Edit or delete anything from My things, and remove your likes and comments at any time.",
  },
];

export default function HowItWorksPage() {
  const newPickHref = useNewPickHref();
  // Links such as the footer's "Good to know" point at a section of this page.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);
  return (
    <div className="container py-10 sm:py-14">
      <PageNav />
      <PageHeader
        eyebrow="How it works"
        title="Recommendations from people, not algorithms."
        description={
          <p>
            Oburpedia is where we pass on what we really love: a recipe, a shop,
            a film, a place. Each pick comes with a reason, from people we know.
          </p>
        }
        actions={
          <>
            <Show when="signed-in">
              <Button asChild size="lg" className="rounded-full">
                <Link href={newPickHref}>
                  Share a pick <ArrowRight />
                </Link>
              </Button>
            </Show>
            <Show when="signed-out">
              <Button asChild size="lg" className="rounded-full">
                <Link href="/sign-up">
                  Join and share <ArrowRight />
                </Link>
              </Button>
            </Show>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="rounded-full"
            >
              <Link href="/">Browse the feed</Link>
            </Button>
          </>
        }
      />

      <section aria-labelledby="steps" className="mt-16">
        <h2 id="steps" className="type-section-title">
          Four steps, about a minute
        </h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-xl bg-card p-5 shadow-sm">
              <span className="font-display text-3xl font-semibold text-accent tabular-nums">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="type-panel-title mt-2">{s.title}</h3>
              <p className="mt-1.5 text-sm text-foreground/80">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="types" className="mt-16">
        <h2 id="types" className="type-section-title">
          What you can share
        </h2>
        <p className="mt-2 max-w-2xl text-foreground/80">
          {PICK_KINDS.length} types, each with its own tags. If you'd recommend
          it, there's a place for it.
        </p>
        <ul className="mt-5 flex flex-wrap gap-2">
          {PICK_KINDS.map((k) => (
            <li key={k}>
              <Link
                href={`/kind/${k}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-paper px-3.5 py-1.5 text-sm font-medium hover:border-foreground/40 active:scale-[0.97]"
              >
                <KindIcon kind={k} className="h-4 w-4" strokeWidth={1.5} />
                {kindPlural(k)}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="features" className="mt-16">
        <h2 id="features" className="type-section-title">
          Everything that makes it easy
        </h2>
        <ul className="mt-6 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <li key={title}>
              <Icon className="h-6 w-6 text-accent" aria-hidden />
              <h3 className="type-panel-title mt-2">{title}</h3>
              <p className="mt-1 text-sm text-foreground/80">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="our-projects-link"
        className="mt-16 rounded-2xl border border-border bg-paper p-6"
      >
        <h2 id="our-projects-link" className="type-section-title">
          Other projects
        </h2>
        <p className="mt-2 text-muted-foreground">
          Projects and maps I have built for the Turkish community, outside
          Oburpedia.
        </p>
        <Button asChild variant="outline" className="mt-5 rounded-full">
          <Link href="/projects">
            See projects <ArrowRight />
          </Link>
        </Button>
      </section>

      <section aria-labelledby="faq" className="mt-16">
        <h2 id="faq" className="type-section-title">
          Questions
        </h2>
        <dl className="mt-6 divide-y divide-border rounded-xl border border-border bg-paper">
          {FAQ.map(({ q, a }) => (
            <div key={q} className="p-5">
              <dt className="font-semibold">{q}</dt>
              <dd className="mt-1 text-sm text-foreground/80">{a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        id="good-to-know"
        aria-labelledby="good-to-know-title"
        className="mt-16 scroll-mt-24 rounded-2xl border border-border bg-paper p-6 sm:p-8"
      >
        <div className="flex items-start gap-3">
          <ShieldCheck
            aria-hidden
            className="mt-1 size-6 shrink-0 text-primary"
          />
          <div>
            <h2 id="good-to-know-title" className="type-section-title">
              Good to know before you rely on a thing
            </h2>
            <p className="mt-3 text-foreground/80">
              Everything here is shared by people, not checked by us. Many
              things were brought in from friendly WhatsApp group chats, so
              think of them as a tip from a friend: a great place to start, not
              the final word.
            </p>
            <ul className="mt-4 space-y-2 text-sm text-foreground/80">
              <li>
                <strong className="text-foreground">
                  Details can be out of date.
                </strong>{" "}
                Prices change, shops close and products get new recipes.
              </li>
              <li>
                <strong className="text-foreground">
                  Links and pictures may not match.
                </strong>{" "}
                Some were found automatically, so the page or photo might be for
                a similar item rather than the exact one.
              </li>
              <li>
                <strong className="text-foreground">
                  Do a quick check of your own.
                </strong>{" "}
                Use the Find it buttons on a thing to look it up, read a few
                reviews, and check allergens, opening hours or prices before you
                buy or go.
              </li>
              <li>
                <strong className="text-foreground">
                  Spot something wrong?
                </strong>{" "}
                Tap <em>Suggest a change</em> or <em>Request removal</em> on the
                thing, and you'll help the next person too.
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="mt-16 rounded-2xl bg-primary px-6 py-10 text-center text-primary-foreground sm:px-10">
        <h2 className="type-section-title">What would you pass on?</h2>
        <p className="mx-auto mt-3 max-w-xl text-primary-foreground/80">
          Someone out there is looking for exactly that recommendation. It takes
          a minute to share.
        </p>
        <Button
          asChild
          size="lg"
          variant="secondary"
          className="mt-6 rounded-full"
        >
          <Link href={newPickHref}>
            Share it now <ArrowRight />
          </Link>
        </Button>
      </section>
    </div>
  );
}
