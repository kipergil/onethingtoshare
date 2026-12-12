import { useAuth } from "@clerk/clerk-react";
import { Redirect, useLocation } from "wouter";
import { FormSkeleton } from "./skeletons";

/** Routes that need a session. Signed-out visitors are sent to sign in and brought back. */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const [location] = useLocation();
  if (!isLoaded) {
    return (
      <div className="container max-w-2xl py-12">
        <FormSkeleton />
      </div>
    );
  }
  if (!isSignedIn) return <Redirect to={`/sign-in?redirect=${encodeURIComponent(location)}`} />;
  return <>{children}</>;
}
