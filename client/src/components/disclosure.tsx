import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

/**
 * The ONE progressive-disclosure component. Every form puts its secondary fields in
 * labelled, collapsed sections built from this, rather than hand-rolling its own.
 */
export function Disclosure({
  title,
  hint,
  defaultOpen = false,
  children,
  className,
}: {
  title: string;
  hint?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const reduce = useReducedMotion();
  const id = useId();
  return (
    <Collapsible open={open} onOpenChange={setOpen} className={cn("rounded-lg border border-border bg-paper", className)}>
      <CollapsibleTrigger
        className="flex w-full items-center justify-between gap-4 rounded-lg px-4 py-3 text-left hover:bg-muted/60"
        aria-describedby={hint ? `${id}-hint` : undefined}
      >
        <span>
          <span className="block text-sm font-semibold">{title}</span>
          {hint ? (
            <span id={`${id}-hint`} className="block text-xs text-muted-foreground">
              {hint}
            </span>
          ) : null}
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", open && "rotate-180")} aria-hidden />
      </CollapsibleTrigger>
      <AnimatePresence initial={false}>
        {open ? (
          <CollapsibleContent forceMount asChild>
            <motion.div
              initial={reduce ? false : { height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={reduce ? undefined : { height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
              className="overflow-hidden"
            >
              <div className="space-y-4 border-t border-border px-4 py-4">{children}</div>
            </motion.div>
          </CollapsibleContent>
        ) : null}
      </AnimatePresence>
    </Collapsible>
  );
}
