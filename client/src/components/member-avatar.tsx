import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

export function MemberAvatar({
  member,
  className,
  shape = "circle",
}: {
  member: { display_name: string | null; username: string; avatar_url: string | null };
  className?: string;
  shape?: "circle" | "arch";
}) {
  // Initials from the username (letters only): "uk-oburlar" → "UO".
  const name = member.username.replace(/[^\p{L}\p{N}]+/gu, " ");
  const round = shape === "arch" ? "arch" : "rounded-full";
  return member.avatar_url ? (
    <img src={member.avatar_url} alt="" referrerPolicy="no-referrer" className={cn("object-cover", round, className)} />
  ) : (
    <span
      aria-hidden
      className={cn("inline-flex items-center justify-center bg-secondary font-display font-semibold text-secondary-foreground", round, className)}
    >
      {initials(name)}
    </span>
  );
}
