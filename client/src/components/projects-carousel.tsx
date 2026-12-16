import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { Link } from "wouter";
import { PROMO, promoContent } from "@shared/promo";
import { ProjectCardBody } from "@/components/our-projects";
import { cn } from "@/lib/utils";

const SWIPE_PX = 40;

/** Homepage carousel: one project card at a time, with arrows, dots, arrow keys and swipe. Hidden when nothing is visible. */
export function ProjectsCarousel() {
  const projects = promoContent(PROMO)?.projects ?? [];
  const [index, setIndex] = useState(0);
  const [startX, setStartX] = useState<number | null>(null);
  if (projects.length === 0) return null;

  const n = projects.length;
  const i = index % n;
  const project = projects[i];
  const go = (delta: number) => setIndex((i + delta + n) % n);

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "ArrowRight") go(1);
    if (e.key === "ArrowLeft") go(-1);
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    setStartX(null);
    if (dx <= -SWIPE_PX) go(1);
    if (dx >= SWIPE_PX) go(-1);
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Diğer projelerimiz"
      onKeyDown={onKeyDown}
      className="mx-auto mt-10 max-w-3xl rounded-2xl border border-border bg-paper p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-6"
      tabIndex={0}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Diğer projelerimiz
        </p>
        <p
          className="text-xs tabular-nums text-muted-foreground"
          aria-live="polite"
        >
          {i + 1} / {n}
        </p>
      </div>

      <div
        role="group"
        aria-roledescription="slide"
        aria-label={`${i + 1} / ${n}: ${project.title}`}
        className="mt-4 min-h-[9.5rem] touch-pan-y"
        onPointerDown={(e) => setStartX(e.clientX)}
        onPointerUp={onPointerUp}
        onPointerLeave={() => setStartX(null)}
      >
        <div
          key={project.id}
          className="motion-safe:animate-in motion-safe:fade-in"
        >
          <ProjectCardBody project={project} where="homepage_carousel" />
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => go(-1)}
          aria-label="Önceki proje"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-background transition-colors duration-200 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95 motion-reduce:transition-none"
        >
          <ChevronLeft aria-hidden />
        </button>

        <div
          className="hidden min-w-0 flex-1 flex-wrap items-center justify-center gap-1 sm:flex"
          role="tablist"
          aria-label="Projeler"
        >
          {projects.map((p, k) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={k === i}
              aria-label={`${k + 1}. ${p.title}`}
              onClick={() => setIndex(k)}
              className="flex h-5 w-5 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                className={cn(
                  "block h-2 rounded-full transition-all duration-200 motion-reduce:transition-none",
                  k === i ? "w-5 bg-accent" : "w-2 bg-muted-foreground/40",
                )}
              />
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => go(1)}
          aria-label="Sonraki proje"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-background transition-colors duration-200 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95 motion-reduce:transition-none"
        >
          <ChevronRight aria-hidden />
        </button>
      </div>

      <div className="mt-4 text-center">
        <Link
          href="/projects"
          className="inline-flex items-center gap-1 rounded-sm text-sm font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Tüm projeleri gör <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>
    </section>
  );
}
