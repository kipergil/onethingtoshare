import { SignIn, SignUp } from "@clerk/clerk-react";
import { useSearch } from "wouter";

function safeRedirect(raw: string | null) {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/me";
}

export function SignInPage() {
  const redirect = safeRedirect(new URLSearchParams(useSearch()).get("redirect"));
  return (
    <div className="container flex justify-center py-14">
      <SignIn routing="hash" signUpUrl="/sign-up" forceRedirectUrl={redirect} />
    </div>
  );
}

export function SignUpPage() {
  return (
    <div className="container flex justify-center py-14">
      <SignUp routing="hash" signInUrl="/sign-in" forceRedirectUrl="/me" />
    </div>
  );
}
