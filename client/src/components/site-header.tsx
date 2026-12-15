import { Show, UserButton, useClerk } from "@clerk/react";
import { CircleHelp, CircleUserRound, ClipboardCheck, Heart, Home, Layers, LayoutGrid, LibraryBig, LogOut, Menu, Plus, Search, Smartphone, UserRound, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { BrandTicker } from "@/components/brand-ticker";
import { useNewPickHref } from "@/lib/new-pick-href";
import { cn } from "@/lib/utils";
import { FOCUS_SEARCH_EVENT } from "@/lib/feed-search";
import { isStaffRole } from "@/lib/permissions";
import { useChanges, useMe } from "@/lib/queries";

function isActive(location: string, href: string) {
  return href === "/" ? location === "/" || location.startsWith("/kind/") : location.startsWith(href);
}

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const [location] = useLocation();
  const active = isActive(location, href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "label-caps whitespace-nowrap rounded-full px-3 py-2 hover:bg-muted active:bg-muted",
        active ? "text-foreground" : "text-muted-foreground",
      )}
    >
      {children}
    </Link>
  );
}

function MenuLink({ href, icon: Icon, children }: { href: string; icon: typeof Home; children: React.ReactNode }) {
  const [location] = useLocation();
  const active = isActive(location, href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-12 items-center gap-3 rounded-lg px-3 text-base hover:bg-muted active:bg-muted",
        active ? "font-semibold text-foreground" : "text-foreground/80",
      )}
    >
      <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
      {children}
    </Link>
  );
}

/** Editors and admins see a Review link with the number of suggestions waiting. */
function StaffReviewLink() {
  const me = useMe();
  const staff = isStaffRole(me.data?.member);
  const waiting = useChanges("review", "pending", staff);
  if (!staff) return null;
  const total = waiting.data?.pages[0]?.total ?? 0;
  // Only when something waits: otherwise it's in the account menu ("Suggested changes").
  if (total === 0) return null;
  return (
    <Button asChild size="icon" variant="ghost" className="relative rounded-full">
      <Link href="/review" aria-label={`Review: ${total} waiting`}>
        <ClipboardCheck className="h-5 w-5" aria-hidden />
        <span className="absolute -right-0.5 -top-0.5 min-w-[1.1rem] rounded-full bg-primary px-1 text-center text-[0.65rem] font-semibold leading-[1.1rem] tabular-nums text-primary-foreground" aria-hidden>
          {total > 99 ? "99+" : total}
        </span>
      </Link>
    </Button>
  );
}

/**
 * Signed-in phones get the logo, a Share button and a menu; everything else lives in the menu
 * so nothing has to squeeze into one row. The menu closes on navigation, Escape and outside taps.
 */
function MobileMenu() {
  const [open, setOpen] = useState(false);
  const [location] = useLocation();
  const { signOut } = useClerk();
  const panelId = useId();
  const profileHref = useProfileHref();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setOpen(false), [location]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="sm:hidden">
      <Button
        ref={buttonRef}
        type="button"
        variant="ghost"
        size="icon"
        className="rounded-full hover:bg-muted hover:text-foreground active:bg-muted aria-expanded:bg-muted"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
      </Button>
      <div
        id={panelId}
        hidden={!open}
        className="absolute inset-x-0 top-full z-dropdown border-b border-border bg-background shadow-lg"
      >
        <nav aria-label="Menu" className="container flex flex-col gap-1 py-3">
          <MenuLink href={profileHref} icon={CircleUserRound}>
            View profile
          </MenuLink>
          <MenuLink href="/" icon={Home}>
            Feed
          </MenuLink>
          <MenuLink href="/collections" icon={LibraryBig}>
            Collections
          </MenuLink>
          <MenuLink href="/me" icon={LayoutGrid}>
            My things
          </MenuLink>
          <MenuLink href="/favorites" icon={Heart}>
            My favorites
          </MenuLink>
          <MenuLink href="/review" icon={ClipboardCheck}>
            Suggested changes
          </MenuLink>
          <MenuLink href="/share-help" icon={Smartphone}>
            Share from your phone
          </MenuLink>
          <MenuLink href="/how-it-works" icon={CircleHelp}>
            How it works
          </MenuLink>
          <MenuLink href="/settings" icon={UserRound}>
            Edit profile
          </MenuLink>
          <button
            type="button"
            onClick={() => void signOut({ redirectUrl: "/" })}
            className="flex min-h-12 items-center gap-3 rounded-lg px-3 text-left text-base text-foreground/80 hover:bg-muted active:bg-muted"
          >
            <LogOut className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
            Sign out
          </button>
        </nav>
      </div>
    </div>
  );
}

/** The member's public profile, once we know their username (else their settings). */
function useProfileHref() {
  const me = useMe();
  return me.data ? `/u/${me.data.member.username}` : "/settings";
}

/** The avatar menu: their profile first, then editing it and the rest. */
function AccountMenu() {
  const profileHref = useProfileHref();
  return (
    <UserButton>
      <UserButton.MenuItems>
        <UserButton.Link label="View profile" labelIcon={<CircleUserRound className="h-4 w-4" aria-hidden />} href={profileHref} />
        <UserButton.Link label="My things" labelIcon={<LayoutGrid className="h-4 w-4" aria-hidden />} href="/me" />
        <UserButton.Link label="My favorites" labelIcon={<Heart className="h-4 w-4" aria-hidden />} href="/favorites" />
        <UserButton.Link label="Edit profile" labelIcon={<UserRound className="h-4 w-4" aria-hidden />} href="/settings" />
        <UserButton.Action label="manageAccount" />
        <UserButton.Link
          label="Suggested changes"
          labelIcon={<ClipboardCheck className="h-4 w-4" aria-hidden />}
          href="/review"
        />
        <UserButton.Link
          label="Share from your phone"
          labelIcon={<Smartphone className="h-4 w-4" aria-hidden />}
          href="/share-help"
        />
      </UserButton.MenuItems>
    </UserButton>
  );
}

export function SiteHeader() {
  const newPickHref = useNewPickHref();
  return (
    <header className="sticky top-0 z-sticky border-b border-border/70 bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="container flex h-16 items-center gap-2 sm:gap-4">
        <Link
          href="/"
          aria-label="One Thing to Share — home"
          className="label-caps min-w-0 truncate rounded-md text-[0.8rem] tracking-[0.22em] text-foreground"
        >
          One <BrandTicker />
          <span className="hidden sm:inline"> to Share</span>
        </Link>
        <span className="rule hidden md:block" />

        {/* Wider screens: everything inline. */}
        <nav className="ml-auto hidden items-center gap-1 sm:flex" aria-label="Main">
          <SearchLink />
          <NavLink href="/">Feed</NavLink>
          <NavLink href="/discover">Discover</NavLink>
          <NavLink href="/collections">Collections</NavLink>
          <NavLink href="/how-it-works">How it works</NavLink>
          <Show when="signed-in">
            <StaffReviewLink />
            <Button asChild size="sm" className="ml-2 rounded-full">
              <Link href={newPickHref}>
                <Plus aria-hidden /> Share
              </Link>
            </Button>
            <span className="ml-2 inline-flex">
              <AccountMenu />
            </span>
          </Show>
          <Show when="signed-out">
            <Button asChild size="sm" variant="outline" className="ml-2 rounded-full">
              <Link href="/sign-in">Sign in</Link>
            </Button>
          </Show>
        </nav>

        {/* Phones: Share (or Sign in) and the menu. */}
        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:hidden">
          <SearchLink />
          <IconLink href="/discover" label="Discover" icon={Layers} />
          <IconLink href="/collections" label="Collections" icon={LibraryBig} />
          <Show when="signed-in">
            <Button asChild size="icon" className="rounded-full">
              <Link href={newPickHref} aria-label="Share something">
                <Plus className="h-5 w-5" aria-hidden />
              </Link>
            </Button>
            <MobileMenu />
          </Show>
          {/* Signed out, the logo is the feed and this is the only other thing to do. */}
          <Show when="signed-out">
            <Button asChild size="sm" variant="outline" className="rounded-full">
              <Link href="/sign-in">Sign in</Link>
            </Button>
          </Show>
        </div>
      </div>
    </header>
  );
}

/** A round icon link in the top bar, shaded on its own page. */
function IconLink({ href, label, icon: Icon }: { href: string; label: string; icon: typeof Search }) {
  const [location] = useLocation();
  const on = location === href;
  return (
    <Button asChild size="icon" variant="ghost" className={cn("rounded-full", on && "bg-muted")}>
      <Link href={href} aria-label={label} aria-current={on ? "page" : undefined}>
        <Icon className="h-5 w-5" aria-hidden />
      </Link>
    </Button>
  );
}

/**
 * The magnifier in the top bar: search lives on the feed. On the feed it focuses the search box;
 * anywhere else it goes to the feed and focuses it there.
 */
function SearchLink() {
  const [location, navigate] = useLocation();
  const onFeed = location === "/" || location.startsWith("/kind/");
  return (
    <Button asChild size="icon" variant="ghost" className="rounded-full">
      <a
        href="/"
        aria-label="Search"
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          if (onFeed) window.dispatchEvent(new Event(FOCUS_SEARCH_EVENT));
          else navigate("/", { state: { focusSearch: true } });
        }}
      >
        <Search className="h-5 w-5" aria-hidden />
      </a>
    </Button>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-border">
      <div className="container flex flex-col items-center gap-2 py-10 text-center">
        <p className="font-display text-lg italic text-muted-foreground">The one thing you'd tell a friend about — pass it on.</p>
        <nav aria-label="Footer" className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
          <Link href="/collections" className="underline-offset-4 hover:text-foreground hover:underline">
            Collections
          </Link>
          <Link href="/how-it-works" className="underline-offset-4 hover:text-foreground hover:underline">
            How it works
          </Link>
          <Link href="/share-help" className="underline-offset-4 hover:text-foreground hover:underline">
            Share from your phone
          </Link>
        </nav>
        <p className="mt-3 max-w-xl text-xs text-muted-foreground">
          Things here are shared by members and many come from WhatsApp group chats, so treat them as friendly tips: details,
          links and pictures may not always be right. Have a quick look yourself before you rely on one.{" "}
          <Link href="/how-it-works#good-to-know" className="underline underline-offset-4 hover:text-foreground">
            Good to know
          </Link>
        </p>
      </div>
    </footer>
  );
}
