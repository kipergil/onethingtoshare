import { ArrowLeft, Home } from "lucide-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { cameFrom, pageName } from "@/lib/nav-memory";
import { cn } from "@/lib/utils";

/**
 * Leaves the page the way the reader arrived: back in history (to the same scroll position)
 * when it was opened inside the app, otherwise to `fallback`.
 */
export function useGoBack(fallback = "/") {
  const [, navigate] = useLocation();
  return () => {
    if (cameFrom()) window.history.back();
    else navigate(fallback);
  };
}

/** Where "Back" will lead, for its label: the page it came from, else the fallback's name. */
export function backLabel(fallbackLabel = "Feed"): string {
  const from = cameFrom();
  return from ? pageName(from) : fallbackLabel;
}

/**
 * A page's way out: "← <where you came from>" and, unless that already is the feed, a Home link.
 * Opened straight from a link, Back goes to `fallback`.
 */
export function PageNav({
  fallback = "/",
  fallbackLabel = "Feed",
  className,
}: {
  fallback?: string;
  fallbackLabel?: string;
  className?: string;
}) {
  const goBack = useGoBack(fallback);
  const from = cameFrom();
  const target = (from ?? fallback).split("?")[0];
  const backIsHome = target === "/";
  return (
    <nav aria-label="Page" className={cn("-ml-3 mb-4 flex items-center gap-1", className)}>
      <Button variant="ghost" size="sm" className="rounded-full text-muted-foreground" onClick={goBack}>
        <ArrowLeft aria-hidden /> {backLabel(fallbackLabel)}
      </Button>
      {backIsHome ? null : (
        <Button asChild variant="ghost" size="sm" className="rounded-full text-muted-foreground">
          <Link href="/">
            <Home aria-hidden /> Home
          </Link>
        </Button>
      )}
    </nav>
  );
}
