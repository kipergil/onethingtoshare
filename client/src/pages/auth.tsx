import { SignIn, SignUp } from "@clerk/react";
import { useSearch } from "wouter";

function safeRedirect(raw: string | null) {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/me";
}

export function SignInPage() {
  const redirect = safeRedirect(new URLSearchParams(useSearch()).get("redirect"));
  return (
    <div className="container flex justify-center py-14">
      <SignIn
        routing="hash"
        signUpUrl={`/sign-up?redirect=${encodeURIComponent(redirect)}`}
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
        signInUrl={`/sign-in?redirect=${encodeURIComponent(redirect)}`}
        forceRedirectUrl={redirect}
      />
    </div>
  );
}
