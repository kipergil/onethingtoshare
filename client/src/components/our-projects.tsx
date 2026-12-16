import { Coffee, ExternalLink } from "lucide-react";
import { PROMO, promoContent, type PromoProject } from "@shared/promo";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics";

/** One project's emoji, title, description and "Aç" link. Shared by the grid and the homepage carousel. */
export function ProjectCardBody({
  project,
  where,
}: {
  project: PromoProject;
  where: string;
}) {
  return (
    <div className="flex min-w-0 gap-4">
      <span
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-muted text-2xl"
        aria-hidden
      >
        {project.emoji}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="font-display text-lg font-semibold leading-snug">
          {project.title}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {project.description}
        </p>
        <a
          href={project.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            track("promo_click", {
              item_id: project.id,
              where,
              input: "project",
            })
          }
          className="mt-3 inline-flex items-center gap-1 rounded-sm text-sm font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Open <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          <span className="sr-only">({project.title})</span>
        </a>
      </div>
    </div>
  );
}

/** Every visible project as a grid, plus the Ko-fi card. Renders nothing when the config leaves nothing to show. */
export function ProjectGrid({ where = "projects_page" }: { where?: string }) {
  const content = promoContent(PROMO);
  if (!content) return null;
  const { projects, kofi } = content;
  return (
    <div>
      {projects.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {projects.map((p) => (
            <li
              key={p.id}
              className="rounded-2xl border border-border bg-paper p-5"
            >
              <ProjectCardBody project={p} where={where} />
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
                track("promo_click", { item_id: "ko-fi", where, input: "kofi" })
              }
            >
              <Coffee aria-hidden /> {kofi.label}
            </a>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
