import { Show, UserButton, useClerk } from "@clerk/react";
import { GA_ID } from "@/lib/analytics";
import { OPEN_CONSENT_EVENT } from "@/components/consent-notice";
import {
  CircleHelp,
  CircleUserRound,
  Info,
  ClipboardCheck,
  Heart,
  Home,
  Layers,
  LayoutGrid,
  LibraryBig,
  LogOut,
  Menu,
  Plus,
  Search,
  Smartphone,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useNewPickHref } from "@/lib/new-pick-href";
import { useSignInHref } from "@/lib/sign-in";
import { cn } from "@/lib/utils";
import { FOCUS_SEARCH_EVENT } from "@/lib/feed-search";
import { isStaffRole } from "@/lib/permissions";
import { useChanges, useMe } from "@/lib/queries";

function isActive(location: string, href: string) {
  return href === "/"
    ? location === "/" || location.startsWith("/kind/")
    : location.startsWith(href);
}

function NavLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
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

function MenuLink({
  href,
  icon: Icon,
  children,
}: {
  href: string;
  icon: typeof Home;
  children: React.ReactNode;
}) {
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
    <Button
      asChild
      size="icon"
      variant="ghost"
      className="relative rounded-full"
    >
      <Link href="/review" aria-label={`Review: ${total} waiting`}>
        <ClipboardCheck className="h-5 w-5" aria-hidden />
        <span
          className="absolute -right-0.5 -top-0.5 min-w-[1.1rem] rounded-full bg-primary px-1 text-center text-[0.65rem] font-semibold leading-[1.1rem] tabular-nums text-primary-foreground"
          aria-hidden
        >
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
      if (rootRef.current && !rootRef.current.contains(e.target as Node))
        setOpen(false);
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
        {open ? (
          <X className="h-5 w-5" aria-hidden />
        ) : (
          <Menu className="h-5 w-5" aria-hidden />
        )}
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
            <LogOut
              className="h-5 w-5 shrink-0 text-muted-foreground"
              aria-hidden
            />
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
        <UserButton.Link
          label="View profile"
          labelIcon={<CircleUserRound className="h-4 w-4" aria-hidden />}
          href={profileHref}
        />
        <UserButton.Link
          label="My things"
          labelIcon={<LayoutGrid className="h-4 w-4" aria-hidden />}
          href="/me"
        />
        <UserButton.Link
          label="My favorites"
          labelIcon={<Heart className="h-4 w-4" aria-hidden />}
          href="/favorites"
        />
        <UserButton.Link
          label="Edit profile"
          labelIcon={<UserRound className="h-4 w-4" aria-hidden />}
          href="/settings"
        />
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
  const signInLink = useSignInHref();
  return (
    <header className="sticky top-0 z-sticky border-b border-border/70 bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="container flex h-16 items-center gap-2 sm:gap-4">
        <Link
          href="/"
          aria-label="Oburpedia — home"
          className="label-caps min-w-0 truncate rounded-md text-[0.8rem] tracking-[0.22em] text-foreground"
        >
          Oburpedia
        </Link>
        <span className="rule hidden md:block" />

        {/* Wider screens: everything inline. */}
        <nav
          className="ml-auto hidden items-center gap-1 sm:flex"
          aria-label="Main"
        >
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
            <Button
              asChild
              size="sm"
              variant="outline"
              className="ml-2 rounded-full"
            >
              <Link href={signInLink}>Sign in</Link>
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
            <Button
              asChild
              size="sm"
              variant="outline"
              className="rounded-full"
            >
              <Link href={signInLink}>Sign in</Link>
            </Button>
          </Show>
        </div>
      </div>
    </header>
  );
}

/** A round icon link in the top bar, shaded on its own page. */
function IconLink({
  href,
  label,
  icon: Icon,
}: {
  href: string;
  label: string;
  icon: typeof Search;
}) {
  const [location] = useLocation();
  const on = location === href;
  return (
    <Button
      asChild
      size="icon"
      variant="ghost"
      className={cn("rounded-full", on && "bg-muted")}
    >
      <Link
        href={href}
        aria-label={label}
        aria-current={on ? "page" : undefined}
      >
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

function FooterLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="rounded-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:opacity-70"
      >
        {children}
      </Link>
    </li>
  );
}

function FooterColumn({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h2 className="label-caps text-[0.7rem] tracking-[0.18em] text-foreground">
        {title}
      </h2>
      <ul className="mt-3 space-y-2 text-sm">{children}</ul>
    </div>
  );
}

/** Site footer. `children` render as the last block, below the copyright row (the homepage uses this for the projects carousel). */
export function SiteFooter({ children }: { children?: React.ReactNode }) {
  const signInLink = useSignInHref();
  const joinLink = useSignInHref("sign-up");
  const profileHref = useProfileHref();
  const newPickHref = useNewPickHref();
  return (
    // Extra room at the bottom on phones, so the feedback button never covers the last line.
    <footer className="mt-24 border-t border-border bg-muted/40 pb-24 sm:pb-0">
      <div className="container py-12">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_3fr]">
          <div className="max-w-xs">
            <Link
              href="/"
              aria-label="Oburpedia — home"
              className="label-caps rounded-sm text-[0.8rem] tracking-[0.22em] text-foreground"
            >
              Oburpedia
            </Link>
            <p className="mt-3 font-display text-lg italic leading-snug text-muted-foreground">
              The picks you'd tell a friend about — pass them on.
            </p>
            <p className="mt-3 text-sm text-muted-foreground">
              Food, shops, places, recipes and finds a group of friends swear
              by, searchable in one place.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            <FooterColumn title="Explore">
              <FooterLink href="/">Feed</FooterLink>
              <FooterLink href="/discover">Discover</FooterLink>
              <FooterLink href="/collections">Collections</FooterLink>
              <FooterLink href="/projects">Diğer projelerimiz</FooterLink>
            </FooterColumn>

            <FooterColumn title="Your account">
              <Show when="signed-in">
                <FooterLink href={newPickHref}>Share something</FooterLink>
                <FooterLink href="/me">My things</FooterLink>
                <FooterLink href="/favorites">My favorites</FooterLink>
                <FooterLink href={profileHref}>Profile</FooterLink>
              </Show>
              <Show when="signed-out">
                <FooterLink href={signInLink}>Sign in</FooterLink>
                <FooterLink href={joinLink}>Join for free</FooterLink>
              </Show>
            </FooterColumn>

            <FooterColumn title="Help">
              <FooterLink href="/how-it-works">How it works</FooterLink>
              <FooterLink href="/share-help">Share from your phone</FooterLink>
              <FooterLink href="/how-it-works#good-to-know">
                Good to know
              </FooterLink>
              {GA_ID ? (
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      window.dispatchEvent(new Event(OPEN_CONSENT_EVENT))
                    }
                    className="rounded-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:opacity-70"
                  >
                    Cookie settings
                  </button>
                </li>
              ) : null}
            </FooterColumn>
          </div>
        </div>

        <section
          aria-labelledby="footer-disclaimer"
          className="mt-10 rounded-xl border border-border bg-paper p-4 sm:p-5"
        >
          <h2
            id="footer-disclaimer"
            className="flex items-center gap-2 text-sm font-semibold text-foreground"
          >
            <Info
              className="h-4 w-4 shrink-0 text-muted-foreground"
              aria-hidden
            />
            Disclaimer
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Everything here is shared by members, and much of it was gathered
            from WhatsApp group chats and filled in with the help of AI. It is
            not checked by us, so titles, prices, links and pictures may be out
            of date or not quite right. Treat each pick as a friendly tip: check
            it yourself before you buy, book or travel, and always check
            allergens and opening hours at the source.{" "}
            <Link
              href="/how-it-works#good-to-know"
              className="rounded-sm font-medium text-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Read more
            </Link>
          </p>
        </section>

        <div className="mt-8 flex flex-col gap-2 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            © <span className="tabular-nums">{new Date().getFullYear()}</span>{" "}
            Oburpedia · A community project, free for everyone.
          </p>
          <p>
            Spotted something wrong? Use “Suggest a change” on any item, or the
            feedback button.
          </p>
        </div>

        {children ? <div className="mt-10">{children}</div> : null}
      </div>
    </footer>
  );
}
