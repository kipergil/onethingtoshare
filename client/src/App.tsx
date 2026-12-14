import { ClerkProvider, useAuth } from "@clerk/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { Route, Switch, useLocation, useSearch } from "wouter";
import { arrive, scrollToWhenReady } from "@/lib/nav-memory";
import { RequireAuth } from "@/components/require-auth";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { TokenContext } from "@/lib/api";
import { makeQueryClient } from "@/lib/query-client";
import { SignInPage, SignUpPage } from "@/pages/auth";
import EditPickPage from "@/pages/edit-pick";
import FeedPage from "@/pages/feed";
import MyPicksPage from "@/pages/my-picks";
import FavoritesPage from "@/pages/favorites";
import DiscoverPage from "@/pages/discover";
import ShareHelpPage from "@/pages/share-help";
import HowItWorksPage from "@/pages/how-it-works";
import SearchPage from "@/pages/search";
import FeedSettingsPage from "@/pages/feed-settings";
import NewPickPage from "@/pages/new-pick";
import NotFound from "@/pages/not-found";
import PickPage from "@/pages/pick";
import ProfilePage from "@/pages/profile";
import SettingsPage from "@/pages/settings";
import SuggestChangePage from "@/pages/suggest-change";
import ReviewPage from "@/pages/review";

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;

/** Feeds the Clerk session token to the API helper; clears cached private data on sign-out. */
function AuthBridge({ children, client }: { children: React.ReactNode; client: ReturnType<typeof makeQueryClient> }) {
  const { getToken, isSignedIn, isLoaded } = useAuth();
  // Public reads never wait for Clerk: until it has loaded (or if it can't), requests go
  // out anonymously. When the session state settles or changes, everything refetches so
  // an owner sees their own drafts and a signed-out visitor sees nothing private.
  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) client.removeQueries({ queryKey: ["me"] });
    client.invalidateQueries();
  }, [isLoaded, isSignedIn, client]);
  const tokenGetter = useCallback(
    () => (isLoaded && isSignedIn ? getToken() : Promise.resolve(null)),
    [getToken, isLoaded, isSignedIn],
  );
  return <TokenContext.Provider value={tokenGetter}>{children}</TokenContext.Provider>;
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
      <Route path="/discover">
        <RequireAuth>
          <DiscoverPage />
        </RequireAuth>
      </Route>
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
      <Route path="/how-it-works" component={HowItWorksPage} />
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
  const [, navigate] = useLocation();
  if (!PUBLISHABLE_KEY) {
    return (
      <div className="container py-24">
        <h1 className="font-display text-4xl font-semibold">Configuration needed</h1>
        <p className="mt-3 text-muted-foreground">Set VITE_CLERK_PUBLISHABLE_KEY (see .env.example) and rebuild.</p>
      </div>
    );
  }
  return (
    <ClerkProvider
      publishableKey={PUBLISHABLE_KEY}
      routerPush={(to) => navigate(to)}
      routerReplace={(to) => navigate(to, { replace: true })}
      afterSignOutUrl="/"
      appearance={{ variables: { borderRadius: "0.75rem", fontFamily: "inherit" } }}
    >
      <QueryClientProvider client={client}>
        <AuthBridge client={client}>
          <ScrollToTop />
          <div className="flex min-h-dvh flex-col">
            <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-toast focus:rounded-md focus:bg-paper focus:px-3 focus:py-2">
              Skip to content
            </a>
            <SiteHeader />
            <main id="main" className="flex-1">
              <Routes />
            </main>
            <SiteFooter />
          </div>
        </AuthBridge>
      </QueryClientProvider>
    </ClerkProvider>
  );
}
