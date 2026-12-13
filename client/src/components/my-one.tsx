import { Star } from "lucide-react";
import { useState } from "react";
import { categoryLabel } from "@shared/categories";
import { PICK_KIND_LABELS } from "@shared/enums";
import { MY_ONE_OVERALL, myOneLabel, myOneSlots } from "@shared/my-one";
import type { Pick } from "@shared/types";
import { cn } from "@/lib/utils";

/** "Freda" from "Freda Kahlo", else the username: how badges name the member. */
export function firstName(m: Pick["member"]): string {
  return m.display_name?.trim().split(/\s+/)[0] || m.username;
}

/** Card text: "Freda's one" (overall) or "Freda's one · Drama", with "+n" for more slots. */
export function myOneBadgeText(pick: Pick): string | null {
  const slots = pick.my_one ?? [];
  if (!slots.length) return null;
  const who = `${firstName(pick.member)}'s one`;
  const tags = slots.filter((s) => s !== MY_ONE_OVERALL);
  if (!tags.length) return who;
  const more = tags.length - 1;
  return `${who} · ${categoryLabel(pick.kind, tags[0]!)}${more ? ` +${more}` : ""}`;
}

/** The star badge a card shows over its cover. */
export function MyOneBadge({ pick, className }: { pick: Pick; className?: string }) {
  const text = myOneBadgeText(pick);
  if (!text) return null;
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 truncate rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground shadow-sm",
        className,
      )}
    >
      <Star className="h-3 w-3 shrink-0 fill-current" aria-hidden />
      <span className="truncate">{text}</span>
    </span>
  );
}

/** The item page's statement: whose one it is, for what, and what it used to be. */
export function MyOneStatement({ pick }: { pick: Pick }) {
  const slots = pick.my_one ?? [];
  const former = (pick.former_my_one ?? []).filter((s) => !slots.includes(s));
  if (!slots.length && !former.length) return null;
  const noun = PICK_KIND_LABELS[pick.kind].noun;
  const name = firstName(pick.member);
  const list = (values: string[]) =>
    values.map((v) => (v === MY_ONE_OVERALL ? `${noun}s overall` : categoryLabel(pick.kind, v))).join(", ");
  return (
    <div className="mt-4 space-y-1.5">
      {slots.length ? (
        <p className="inline-flex flex-wrap items-center gap-1.5 rounded-lg bg-accent/10 px-3 py-1.5 text-sm text-accent">
          <Star className="h-4 w-4 fill-current" aria-hidden />
          <span>
            <strong>{name}'s one</strong> for {list(slots)}
          </span>
        </p>
      ) : null}
      {former.length ? <p className="text-xs text-muted-foreground">Previously {name}'s one for {list(former)}</p> : null}
    </div>
  );
}

/**
 * The owner's control: mark this pick as your one overall for its kind, or for any of its
 * tags. Each change is saved straight away; a slot another of your picks held moves here.
 */
export function MyOnePanel({
  pick,
  saving,
  onChange,
}: {
  pick: Pick;
  saving?: boolean;
  onChange: (slots: string[]) => Promise<{ replaced: Array<{ id: string; title: string; slots: string[] }> }>;
}) {
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  if (pick.my_one === undefined) return null; // before the migration
  const held = pick.my_one;
  const published = pick.status === "published";

  async function toggle(slot: string) {
    const next = held.includes(slot) ? held.filter((s) => s !== slot) : [...held, slot];
    setMessage(null);
    try {
      const { replaced } = await onChange(next);
      setMessage(
        replaced.length
          ? {
              tone: "ok",
              text: replaced
                .map((r) => `“${r.title}” was your one for ${r.slots.map((s) => myOneLabel(pick.kind, s)).join(", ")} — it's kept as previously.`)
                .join(" "),
            }
          : null,
      );
    } catch (err) {
      setMessage({ tone: "error", text: err instanceof Error ? err.message : "That didn't save" });
    }
  }

  return (
    <section aria-labelledby="my-one-title" className="mt-6 rounded-xl border border-dashed border-accent/40 bg-accent/5 p-4">
      <h2 id="my-one-title" className="flex items-center gap-1.5 text-sm font-semibold">
        <Star className="h-4 w-4 text-accent" aria-hidden /> Is this your one?
      </h2>
      {published ? (
        <>
          <p className="mt-1 text-xs text-muted-foreground">
            Mark it as the one you'd pick above all others — overall, or for any of its tags. You have one per slot; picking a new one keeps the
            old as “previously”.
          </p>
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Your one for">
            {myOneSlots(pick.categories ?? []).map((slot) => {
              const on = held.includes(slot);
              return (
                <li key={slot}>
                  <button
                    type="button"
                    aria-pressed={on}
                    disabled={saving}
                    onClick={() => void toggle(slot)}
                    className={cn(
                      "inline-flex min-h-8 items-center gap-1 rounded-full border px-3 text-[0.8rem] font-medium active:scale-[0.97] disabled:opacity-60",
                      on ? "border-accent bg-accent text-accent-foreground" : "border-border bg-paper text-foreground/80 hover:border-foreground/40",
                    )}
                  >
                    <Star className={cn("h-3 w-3", on && "fill-current")} aria-hidden />
                    {myOneLabel(pick.kind, slot)}
                  </button>
                </li>
              );
            })}
          </ul>
          {!pick.categories?.length ? <p className="mt-2 text-xs text-muted-foreground">Add tags to make it your one for a tag too.</p> : null}
        </>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">Publish it first — only shared picks can be your one.</p>
      )}
      {message ? (
        <p className={cn("mt-2 text-xs", message.tone === "error" ? "text-destructive" : "text-foreground/80")} role={message.tone === "error" ? "alert" : "status"}>
          {message.text}
        </p>
      ) : null}
    </section>
  );
}
