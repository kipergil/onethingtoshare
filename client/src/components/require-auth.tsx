import { signInHref } from "@/lib/sign-in";
import { useAuth } from "@clerk/react";
import { Redirect, useLocation, useSearch } from "wouter";
import { FormSkeleton } from "./skeletons";

/** Routes that need a session. Signed-out visitors are sent to sign in and brought back,
 * query string included (a shared message arrives in it). */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const [location] = useLocation();
  const search = useSearch();
  if (!isLoaded) {
    return (
      <div className="container max-w-2xl py-12">
        <FormSkeleton />
      </div>
    );
  }
  if (!isSignedIn) return <Redirect to={signInHref(search ? `${location}?${search}` : location)} />;
  return <>{children}</>;
}
