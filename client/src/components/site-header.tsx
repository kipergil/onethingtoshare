import { Show, UserButton } from "@clerk/react";
import { Plus } from "lucide-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const [location] = useLocation();
  const active = href === "/" ? location === "/" || location.startsWith("/kind/") : location.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn("label-caps rounded-full px-3 py-2 hover:bg-muted", active ? "text-foreground" : "text-muted-foreground")}
    >
      {children}
    </Link>
  );
}

export function SiteHeader() {
  const year = new Date().getFullYear();
  return (
    <header className="sticky top-0 z-sticky border-b border-border/70 bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="container flex h-16 items-center gap-4">
        <Link href="/" className="label-caps shrink-0 rounded-md text-[0.8rem] tracking-[0.22em] text-foreground">
          One Thing to Share
        </Link>
        <span className="rule hidden md:block" />
        <span className="label-caps hidden shrink-0 text-muted-foreground tabular-nums md:block">Favourites · {year}</span>
        <nav className="ml-auto flex items-center gap-1" aria-label="Main">
          <NavLink href="/">Feed</NavLink>
          <Show when="signed-in">
            <NavLink href="/me">My picks</NavLink>
          </Show>
          <span className="hidden sm:block">
            <NavLink href="/pricing">Pricing</NavLink>
          </span>
          <Show when="signed-in">
            <Button asChild size="sm" className="ml-2 rounded-full">
              <Link href="/new">
                <Plus /> Share
              </Link>
            </Button>
            <span className="ml-2 inline-flex">
              <UserButton>
                <UserButton.MenuItems>
                  <UserButton.Link label="Profile & plan" labelIcon={<span aria-hidden>⚙</span>} href="/settings" />
                </UserButton.MenuItems>
              </UserButton>
            </span>
          </Show>
          <Show when="signed-out">
            <Button asChild size="sm" variant="outline" className="ml-2 rounded-full">
              <Link href="/sign-in">Sign in</Link>
            </Button>
          </Show>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-border">
      <div className="container flex flex-col items-center gap-2 py-10 text-center">
        <p className="font-display text-lg italic text-muted-foreground">One film, one book, one place — the one thing you'd share.</p>
        <p className="text-xs text-muted-foreground">
          <Link href="/pricing" className="hover:text-foreground">Pricing</Link>
        </p>
      </div>
    </footer>
  );
}
