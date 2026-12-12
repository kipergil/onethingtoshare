import { Show, UserButton } from "@clerk/react";
import { Plus, Smartphone } from "lucide-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function NavLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  const [location] = useLocation();
  const active = href === "/" ? location === "/" || location.startsWith("/kind/") : location.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn("label-caps whitespace-nowrap rounded-full px-2 py-2 hover:bg-muted sm:px-3", active ? "text-foreground" : "text-muted-foreground", className)}
    >
      {children}
    </Link>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-sticky border-b border-border/70 bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="container flex h-16 items-center gap-2 sm:gap-4">
        <Link href="/" className="label-caps shrink-0 rounded-md text-[0.8rem] tracking-[0.22em] text-foreground">
          <span className="sm:hidden">One Thing</span>
          <span className="hidden sm:inline">One Thing to Share</span>
        </Link>
        <span className="rule hidden md:block" />
        <span className="label-caps hidden shrink-0 text-muted-foreground md:block">Favourites</span>
        <nav className="ml-auto flex items-center gap-1" aria-label="Main">
          {/* The logo is also the way to the feed, so on the narrowest phones this link steps aside. */}
          <NavLink href="/" className="max-[359px]:hidden">
            Feed
          </NavLink>
          <Show when="signed-in">
            <NavLink href="/me">My picks</NavLink>
          </Show>
          <Show when="signed-in">
            <Button asChild size="sm" className="ml-1 rounded-full sm:ml-2">
              <Link href="/new" aria-label="Share something">
                <Plus aria-hidden /> <span className="hidden sm:inline">Share</span>
              </Link>
            </Button>
            <span className="ml-1 inline-flex sm:ml-2">
              <UserButton>
                <UserButton.MenuItems>
                  <UserButton.Link label="Profile" labelIcon={<span aria-hidden>⚙</span>} href="/settings" />
                  <UserButton.Link
                    label="Share from your phone"
                    labelIcon={<Smartphone className="h-4 w-4" aria-hidden />}
                    href="/share-help"
                  />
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
      </div>
    </footer>
  );
}
