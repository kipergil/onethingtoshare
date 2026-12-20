import { ClerkProvider, useAuth } from "@clerk/react";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
} from "react";
import { canonicalUrl } from "@shared/site";
import { Route, Switch, useLocation, useSearch } from "wouter";
import { Analytics } from "@vercel/analytics/react";
import { arrive, scrollToWhenReady } from "@/lib/nav-memory";
import { initAnalytics, setSignedIn, track, trackPage } from "@/lib/analytics";
import { ConsentNotice } from "@/components/consent-notice";
import { RequireAuth } from "@/components/require-auth";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { ProjectsCarousel } from "@/components/projects-carousel";
import { TokenContext } from "@/lib/api";
import { makeQueryClient } from "@/lib/query-client";
import { usePrefetchCollections } from "@/lib/queries";
import NotFound from "@/pages/not-found";

/**
 * Each page is its own chunk, so opening one link (a pick shared in a chat, say) downloads
 * that page and not the whole app. `preload` fetches a chunk ahead of need.
 */
// Route components take whatever wouter passes (route params), hence `any`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function page(load: () => Promise<{ default: ComponentType<any> }>) {
  return Object.assign(lazy(load), { preload: load });
}
const FeedPage = page(() => import("@/pages/feed"));
const PickPage = page(() => import("@/pages/pick"));
const ProfilePage = page(() => import("@/pages/profile"));
const SignInPage = page(() =>
  import("@/pages/auth").then((m) => ({ default: m.SignInPage })),
);
const SignUpPage = page(() =>
  import("@/pages/auth").then((m) => ({ default: m.SignUpPage })),
);
const EditPickPage = page(() => import("@/pages/edit-pick"));
const MyPicksPage = page(() => import("@/pages/my-picks"));
const FavoritesPage = page(() => import("@/pages/favorites"));
const DiscoverPage = page(() => import("@/pages/discover"));
const ShareHelpPage = page(() => import("@/pages/share-help"));
const CollectionsPage = page(() => import("@/pages/collections"));
const CollectionPage = page(() => import("@/pages/collection"));
const HowItWorksPage = page(() => import("@/pages/how-it-works"));
const OurProjectsPage = page(() => import("@/pages/our-projects"));
const SearchPage = page(() => import("@/pages/search"));
const FeedSettingsPage = page(() => import("@/pages/feed-settings"));
const NewPickPage = page(() => import("@/pages/new-pick"));
const SettingsPage = page(() => import("@/pages/settings"));
const SuggestChangePage = page(() => import("@/pages/suggest-change"));
const ReviewPage = page(() => import("@/pages/review"));

/** The pages most visits move between, fetched once the browser is idle so the first tap on a card doesn't wait. */
function usePreloadCommonPages() {
  useEffect(() => {
    const go = () =>
      [FeedPage, PickPage, ProfilePage].forEach(
        (p) => void p.preload().catch(() => undefined),
      );
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(go, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const t = setTimeout(go, 2000);
    return () => clearTimeout(t);
  }, []);
}

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as
  | string
  | undefined;

/** Answers that are the same whoever asks ("More like this" of a published pick). */
const viewerIndependent = (key: readonly unknown[]) =>
  key[0] === "similar" || key[0] === "sections";

/**
 * The moment a pointer or keyboard reaches a link to /collections, fetch that page's code and its
 * list, so the click lands on a page that is already there.
 */
function PrefetchCollections() {
  const prefetch = usePrefetchCollections();
  useEffect(() => {
    let done = false;
    const onIntent = (e: Event) => {
      if (done) return;
      const a = (e.target as Element | null)?.closest?.(
        'a[href="/collections"], a[href^="/collections?"], a[href^="/collections/"]',
      );
      if (!a) return;
      done = true;
      void CollectionsPage.preload();
      prefetch();
    };
    for (const type of ["pointerover", "focusin", "touchstart"])
      document.addEventListener(type, onIntent, { passive: true });
    return () => {
      for (const type of ["pointerover", "focusin", "touchstart"])
        document.removeEventListener(type, onIntent);
    };
  }, [prefetch]);
  return null;
}

/** Feeds the Clerk session token to the API helper; clears cached private data on sign-out. */
function AuthBridge({
  children,
  client,
}: {
  children: React.ReactNode;
  client: ReturnType<typeof makeQueryClient>;
}) {
  const { getToken, isSignedIn, isLoaded } = useAuth();
  // Public reads never wait for Clerk: until it has loaded (or if it can't), requests go
  // out anonymously. When the session changes from what those requests were sent as,
  // everything refetches so an owner sees their own drafts and a signed-out visitor sees
  // nothing private. A visitor who turns out to be signed out changed nothing: the anonymous
  // answers stand, rather than every request going out twice.
  const sentAs = useRef<boolean>(false);
  useEffect(() => {
    if (!isLoaded) return;
    const signedIn = !!isSignedIn;
    if (!signedIn) client.removeQueries({ queryKey: ["me"] });
    if (signedIn !== sentAs.current)
      client.invalidateQueries({
        predicate: (q) => !viewerIndependent(q.queryKey),
      });
    sentAs.current = signedIn;
  }, [isLoaded, isSignedIn, client]);
  // Analytics: whether the visitor is signed in, and a "login" when a session starts during the visit.
  const seen = useRef<boolean | null>(null);
  useEffect(() => {
    if (!isLoaded) return;
    const signedIn = !!isSignedIn;
    setSignedIn(signedIn);
    if (seen.current === false && signedIn) track("login");
    seen.current = signedIn;
  }, [isLoaded, isSignedIn]);
  const tokenGetter = useCallback(
    () => (isLoaded && isSignedIn ? getToken() : Promise.resolve(null)),
    [getToken, isLoaded, isSignedIn],
  );
  return (
    <TokenContext.Provider value={tokenGetter}>
      {children}
    </TokenContext.Provider>
  );
}

/** A new page starts at the top; going back (or forward) returns to where it was left. */
function ScrollToTop() {
  const [location] = useLocation();
  const search = useSearch();
  const key = search ? `${location}?${search}` : location;
  // A block body on purpose: newer browsers return a Promise from scrollTo, and an effect
  // that returns anything but a clean-up function makes React throw on the next navigation.
  useLayoutEffect(() => {
    const y = arrive(key);
    if (y !== null) scrollToWhenReady(y);
  }, [key]);
  return null;
}

/** Points search engines at this page's one address on the site's own host (never a vercel.app copy). */
function CanonicalLink() {
  const [location] = useLocation();
  useEffect(() => {
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "canonical";
      document.head.appendChild(link);
    }
    link.href = canonicalUrl(location);
  }, [location]);
  return null;
}

/** One page_view per page (not per keystroke in a search box: the query is part of the page). */
function AnalyticsPages() {
  const [location] = useLocation();
  const search = useSearch();
  const latest = useRef(search);
  latest.current = search;
  useEffect(() => {
    initAnalytics();
  }, []);
  useEffect(() => {
    // After the page has had a moment to set its title.
    const t = window.setTimeout(() => trackPage(location, latest.current), 300);
    return () => window.clearTimeout(t);
  }, [location]);
  return null;
}

function Routes() {
  return (
    <Switch>
      <Route path="/" component={FeedPage} />
      <Route path="/kind/:kind" component={FeedPage} />
      <Route path="/u/:username" component={ProfilePage} />
      <Route path="/p/:id" component={PickPage} />
      <Route path="/sign-in" component={SignInPage} />
      <Route path="/sign-up" component={SignUpPage} />
      <Route path="/me">
        <RequireAuth>
          <MyPicksPage />
        </RequireAuth>
      </Route>
      {/* Open to everyone: signed out, it's a first look of a few cards. */}
      <Route path="/discover" component={DiscoverPage} />
      <Route path="/favorites">
        <RequireAuth>
          <FavoritesPage />
        </RequireAuth>
      </Route>
      <Route path="/new">
        <RequireAuth>
          <NewPickPage />
        </RequireAuth>
      </Route>
      <Route path="/share">
        <RequireAuth>
          <NewPickPage />
        </RequireAuth>
      </Route>
      <Route path="/share-help" component={ShareHelpPage} />
      <Route path="/collections" component={CollectionsPage} />
      <Route path="/collections/:slug" component={CollectionPage} />
      <Route path="/how-it-works" component={HowItWorksPage} />
      <Route path="/projects" component={OurProjectsPage} />
      <Route path="/search" component={SearchPage} />
      <Route path="/picks/:id/edit">
        <RequireAuth>
          <EditPickPage />
        </RequireAuth>
      </Route>
      <Route path="/picks/:id/suggest">
        <RequireAuth>
          <SuggestChangePage />
        </RequireAuth>
      </Route>
      <Route path="/review">
        <RequireAuth>
          <ReviewPage />
        </RequireAuth>
      </Route>
      <Route path="/feed-settings">
        <RequireAuth>
          <FeedSettingsPage />
        </RequireAuth>
      </Route>
      <Route path="/settings">
        <RequireAuth>
          <SettingsPage />
        </RequireAuth>
      </Route>
      <Route component={NotFound} />
    </Switch>
  );
}

export default function App() {
  const [client] = useState(makeQueryClient);
  usePreloadCommonPages();
  const [, navigate] = useLocation();
  if (!PUBLISHABLE_KEY) {
    return (
      <div className="container py-24">
        <h1 className="font-display text-4xl font-semibold">
          Configuration needed
        </h1>
        <p className="mt-3 text-muted-foreground">
          Set VITE_CLERK_PUBLISHABLE_KEY (see .env.example) and rebuild.
        </p>
      </div>
    );
  }
  return (
    <ClerkProvider
      publishableKey={PUBLISHABLE_KEY}
      routerPush={(to) => navigate(to)}
      routerReplace={(to) => navigate(to, { replace: true })}
      afterSignOutUrl="/"
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      appearance={{
        variables: { borderRadius: "0.75rem", fontFamily: "inherit" },
      }}
    >
      <QueryClientProvider client={client}>
        <AuthBridge client={client}>
          <ScrollToTop />
          <AnalyticsPages />
          <CanonicalLink />
          <PrefetchCollections />
          <div className="flex min-h-dvh flex-col">
            <a
              href="#main"
              className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-toast focus:rounded-md focus:bg-paper focus:px-3 focus:py-2"
            >
              Skip to content
            </a>
            <SiteHeader />
            <main id="main" className="flex-1">
              {/* While a page's chunk arrives: hold the space, so the footer doesn't flash up. */}
              <Suspense fallback={<div className="min-h-[70vh]" aria-busy />}>
                <Routes />
              </Suspense>
            </main>
            <FooterWithHomeProjects />
          </div>
          <ConsentNotice />
          <Analytics />
        </AuthBridge>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

/** The footer, with the projects carousel as its last block on the homepage only. */
function FooterWithHomeProjects() {
  const [location] = useLocation();
  return (
    <SiteFooter>{location === "/" ? <ProjectsCarousel /> : null}</SiteFooter>
  );
}
