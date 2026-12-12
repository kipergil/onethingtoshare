import { SignedIn, SignedOut } from "@clerk/clerk-react";
import { Check, Loader2 } from "lucide-react";
import { Link } from "wouter";
import { PRICING } from "@shared/pricing";
import { Button } from "@/components/ui/button";
import { useBillingRedirect, useConfig, useMe } from "@/lib/queries";
import { cn } from "@/lib/utils";

function PlusCta() {
  const me = useMe();
  const config = useConfig();
  const checkout = useBillingRedirect("checkout");
  if (me.data?.member.tier === "plus") return <Button disabled variant="secondary" className="w-full">Your plan</Button>;
  if (config.data && !config.data.billingEnabled) return <Button disabled variant="secondary" className="w-full">Opening soon</Button>;
  return (
    <Button className="w-full" onClick={() => checkout.mutate()} disabled={checkout.isPending || !me.data}>
      {checkout.isPending ? <Loader2 className="animate-spin" /> : null} Upgrade
    </Button>
  );
}

export default function PricingPage() {
  return (
    <div className="container max-w-4xl py-10 sm:py-14">
      <p className="label-caps text-muted-foreground">Pricing</p>
      <h1 className="mt-2 font-display text-5xl font-semibold tracking-tight sm:text-6xl">One is the point. Five is allowed.</h1>
      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {PRICING.map((plan) => (
          <section key={plan.tier} className={cn("flex flex-col rounded-xl p-6", plan.tier === "plus" ? "bg-primary text-primary-foreground" : "bg-card")}>
            <h2 className="label-caps">{plan.name}</h2>
            <p className="mt-4 font-display text-5xl font-semibold tabular-nums">
              {plan.price}
              <span className="ml-2 font-sans text-base font-medium opacity-75">{plan.cadence}</span>
            </p>
            <p className="mt-2 opacity-85">{plan.blurb}</p>
            <ul className="mt-6 space-y-2">
              {plan.features.map((f) => (
                <li key={f.label} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span>{f.label}</span>
                </li>
              ))}
            </ul>
            <div className="mt-8 pt-2">
              <SignedOut>
                <Button asChild variant={plan.tier === "plus" ? "secondary" : "default"} className="w-full">
                  <Link href="/sign-up">Start free</Link>
                </Button>
              </SignedOut>
              <SignedIn>{plan.tier === "plus" ? <PlusCta /> : <Button asChild variant="outline" className="w-full"><Link href="/me">Go to my picks</Link></Button>}</SignedIn>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
