import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { FILTER_KIND_ORDER, type PickKind } from "@shared/enums";

/** One short word per type, for "One ___ to Share". */
export const TICKER_WORDS: Record<PickKind, string> = {
  supermarket_product: "Product",
  place: "Place",
  recipe: "Recipe",
  service: "Service",
  electronics: "Gadget",
  book: "Book",
  series: "Series",
  movie: "Movie",
  podcast: "Podcast",
  music: "Song",
  clothing: "Outfit",
};

export const HOME_WORD = "Thing";
const HOME_MS = 4000;
const WORD_MS = 1600;

/** "Thing", then a few type words, back to "Thing", the next few… — the brand always comes back. */
export function tickerSequence(words: readonly string[], perRound = 3): string[] {
  const out: string[] = [];
  for (let i = 0; i < words.length; i += perRound) out.push(HOME_WORD, ...words.slice(i, i + perRound));
  return out;
}

const SEQUENCE = tickerSequence(FILTER_KIND_ORDER.map((k) => TICKER_WORDS[k]));

/**
 * The word in "One ___ to Share", rolling like a news ticker through the item types and
 * returning to "Thing". Still, as plain "Thing", for anyone who prefers reduced motion.
 */
export function BrandTicker() {
  const still = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (still) return;
    const word = SEQUENCE[i % SEQUENCE.length];
    const t = setTimeout(() => setI((n) => (n + 1) % SEQUENCE.length), word === HOME_WORD ? HOME_MS : WORD_MS);
    return () => clearTimeout(t);
  }, [i, still]);
  const word = still ? HOME_WORD : SEQUENCE[i];
  return (
    <span aria-hidden className="relative inline-flex overflow-hidden align-bottom">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={word}
          className="inline-block"
          initial={{ y: "100%", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: "-100%", opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
        >
          {word}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
