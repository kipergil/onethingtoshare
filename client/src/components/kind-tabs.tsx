import { Link } from "wouter";
import { PICK_KINDS, type PickKind } from "@shared/enums";
import { kindPlural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { KindIcon } from "./kind-icon";

export function KindTabs({ active }: { active?: PickKind }) {
  const item = (href: string, label: React.ReactNode, on: boolean, key: string) => (
    <Link
      key={key}
      href={href}
      aria-current={on ? "page" : undefined}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium",
        on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-paper text-foreground/80 hover:border-foreground/40",
      )}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Kinds" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
      {item("/", "Everything", !active, "all")}
      {PICK_KINDS.map((k) =>
        item(
          `/kind/${k}`,
          <>
            <KindIcon kind={k} className="h-4 w-4" strokeWidth={1.5} />
            {kindPlural(k)}
          </>,
          active === k,
          k,
        ),
      )}
    </nav>
  );
}
