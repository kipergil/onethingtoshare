import { SignIn, SignUp } from "@clerk/react";
import { useSearch } from "wouter";
import { safeRedirect, signInHref } from "@/lib/sign-in";

export function SignInPage() {
  const redirect = safeRedirect(new URLSearchParams(useSearch()).get("redirect"));
  return (
    <div className="container flex justify-center py-14">
      <SignIn
        routing="hash"
        signUpUrl={signInHref(redirect, "sign-up")}
        forceRedirectUrl={redirect}
      />
    </div>
  );
}

export function SignUpPage() {
  const redirect = safeRedirect(new URLSearchParams(useSearch()).get("redirect"));
  return (
    <div className="container flex justify-center py-14">
      <SignUp
        routing="hash"
        signInUrl={signInHref(redirect)}
        forceRedirectUrl={redirect}
      />
    </div>
  );
}
