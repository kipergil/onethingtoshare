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
          "break-words font-display text-4xl font-semibold leading-[0.95] tracking-tight [text-wrap:balance] sm:text-6xl",
          eyebrow ? "mt-3" : null,
          titleClassName,
        )}
      >
        {title}
      </h1>
      {description ? <div className="mt-4 max-w-2xl text-foreground/80 [text-wrap:pretty]">{description}</div> : null}
      {actions ? <div className="mt-6 flex flex-wrap items-center justify-center gap-2">{actions}</div> : null}
      {children}
    </header>
  );
}
