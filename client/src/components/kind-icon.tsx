import { BookOpen, ChefHat, Film, Handshake, MapPin, Mic, Music, Shirt, ShoppingBasket, Smartphone, Tv, type LucideProps } from "lucide-react";
import type { PickKind } from "@shared/enums";

const ICONS: Record<PickKind, React.ComponentType<LucideProps>> = {
  movie: Film,
  series: Tv,
  book: BookOpen,
  music: Music,
  podcast: Mic,
  place: MapPin,
  service: Handshake,
  supermarket_product: ShoppingBasket,
  clothing: Shirt,
  recipe: ChefHat,
  electronics: Smartphone,
};

export function KindIcon({ kind, ...props }: { kind: PickKind } & LucideProps) {
  const Icon = ICONS[kind];
  return <Icon aria-hidden {...props} />;
}
