import { Link } from "wouter";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="container flex max-w-xl flex-col items-center py-24 text-center">
      <p className="label-caps text-muted-foreground">404</p>
      <h1 className="type-page-title mt-3">Nothing to share here.</h1>
      <Button asChild className="mt-8 rounded-full">
        <Link href="/">Back to the feed</Link>
      </Button>
    </div>
  );
}
