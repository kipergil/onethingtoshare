import { useEffect, useRef, useState } from "react";

/**
 * True once the element comes within `margin` of the screen, and true from then on: for parts
 * of a page that needn't load until someone scrolls towards them. Where the browser can't tell
 * (no IntersectionObserver), it's true at once.
 */
export function useNearScreen<T extends Element>(margin = "600px") {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const el = ref.current;
    if (near || !el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: margin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near, margin]);
  return [ref, near] as const;
}
