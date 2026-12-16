import { useEffect, useRef } from "react";
import { track } from "@/lib/analytics";
import { Button } from "@/components/ui/button";

/**
 * The end of a paged list: loads the next page by itself as the reader nears the bottom,
 * with a "Show more" button as the fallback (no IntersectionObserver, or the reader prefers to click).
 */
export function LoadMore({ hasMore, loading, onMore, label = "Show more" }: { hasMore: boolean; loading: boolean; onMore: () => void; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef({ hasMore, loading, onMore });
  latest.current = { hasMore, loading, onMore };

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        const { hasMore, loading, onMore } = latest.current;
        if (entries.some((e) => e.isIntersecting) && hasMore && !loading) {
          track("load_more", { where: location.pathname, input: "scroll" });
          onMore();
        }
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore]);

  if (!hasMore) return null;
  return (
    <div ref={ref} className="mt-8 flex justify-center">
      <Button variant="outline" className="rounded-full" onClick={() => {
          track("load_more", { where: location.pathname, input: "button" });
          onMore();
        }} disabled={loading} aria-busy={loading}>
        {loading ? "Loading…" : label}
      </Button>
    </div>
  );
}
