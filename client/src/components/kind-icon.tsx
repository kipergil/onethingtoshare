import { BookOpen, Film, Footprints, Handshake, MapPin, Mic, Music, Sparkles, Tv, type LucideProps } from "lucide-react";
import type { PickKind } from "@shared/enums";

const ICONS: Record<PickKind, React.ComponentType<LucideProps>> = {
  movie: Film,
  series: Tv,
  book: BookOpen,
  music: Music,
  podcast: Mic,
  place: MapPin,
  service: Handshake,
  activity: Footprints,
  other: Sparkles,
};

export function KindIcon({ kind, ...props }: { kind: PickKind } & LucideProps) {
  const Icon = ICONS[kind];
  return <Icon aria-hidden {...props} />;
}
