import { Coffee, ExternalLink } from "lucide-react";
import { PROMO, promoContent } from "@shared/promo";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics";

/** "Our own projects": the cards and the Ko-fi card, as set in shared/promo.ts. Hidden when nothing is left to show. */
export function OurProjects() {
  const content = promoContent(PROMO);
  if (!content) return null;
  const { projects, kofi } = content;
  return (
    <section aria-labelledby="our-projects" className="mt-16">
      <h2 id="our-projects" className="type-section-title">
        {PROMO.title}
      </h2>
      <p className="mt-2 max-w-2xl text-muted-foreground">{PROMO.intro}</p>

      {projects.length > 0 ? (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {projects.map((p) => (
            <li
              key={p.id}
              className="flex min-w-0 gap-4 rounded-2xl border border-border bg-paper p-5"
            >
              <span
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-muted text-2xl"
                aria-hidden
              >
                {p.emoji}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-lg font-semibold leading-snug">
                  {p.title}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {p.description}
                </p>
                <a
                  href={p.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    track("promo_click", {
                      item_id: p.id,
                      where: "how_it_works",
                      input: "project",
                    })
                  }
                  className="mt-3 inline-flex items-center gap-1 rounded-sm text-sm font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Aç <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  <span className="sr-only">({p.title})</span>
                </a>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {kofi ? (
        <div className="mt-6 flex flex-col items-start gap-3 rounded-2xl border border-dashed border-border p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">{kofi.text}</p>
          <Button asChild className="shrink-0 rounded-full">
            <a
              href={kofi.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                track("promo_click", {
                  item_id: "ko-fi",
                  where: "how_it_works",
                  input: "kofi",
                })
              }
            >
              <Coffee aria-hidden /> {kofi.label}
            </a>
          </Button>
        </div>
      ) : null}
    </section>
  );
}
