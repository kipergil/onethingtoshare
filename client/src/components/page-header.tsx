import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** How wide a page's forms and reading text go, centred inside the full-width page. */
export const PAGE_BODY = "mx-auto w-full max-w-2xl";

/**
 * The top of every page, centred: a small label, the title, a line or two about the page, and
 * its main buttons. Pages are all the feed's width; this keeps their tops looking the same.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
  titleClassName,
  children,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  titleClassName?: string;
  /** Anything else that belongs to the top (tabs, chips), centred under the buttons. */
  children?: ReactNode;
}) {
  return (
    <header className={cn("mx-auto flex max-w-3xl flex-col items-center text-center", className)}>
      {eyebrow ? <p className="label-caps text-muted-foreground">{eyebrow}</p> : null}
      <h1
        className={cn(
          "type-page-title",
          eyebrow ? "mt-3" : null,
          titleClassName,
        )}
      >
        {title}
      </h1>
      {description ? <div className="type-lead mt-4 max-w-2xl">{description}</div> : null}
      {actions ? <div className="mt-6 flex flex-wrap items-center justify-center gap-2">{actions}</div> : null}
      {children}
    </header>
  );
}
