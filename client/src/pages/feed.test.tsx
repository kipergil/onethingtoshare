import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Route, Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import type { FeedResponse, Pick } from "@shared/types";
import FeedPage from "./feed";
import { FEED_SUBTITLE } from "@/lib/feed-subtitle";

vi.mock("@clerk/react", () => ({
  useAuth: () => ({ isSignedIn: false }),
  Show: ({ when, children }: { when: string; children: ReactNode }) => (when === "signed-out" ? <>{children}</> : null),
}));

const pick: Pick = {
  id: "p1", kind: "book", title: "London Falling", creator: null, note: null, link_url: null, image_url: null,
  status: "published", date_created: "2026-12-01T10:00:00Z", date_updated: null,
  member: { id: "m1", username: "freda", display_name: "Freda", avatar_url: null },
};

function renderAt(path: string, picks: Pick[] = [pick]) {
  const body = { picks, page: 1, hasMore: false } as FeedResponse;
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
  const [p, q = ""] = path.split("?");
  const loc = memoryLocation({ path: p, searchPath: q });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Router hook={loc.hook} searchHook={loc.searchHook}>
        <Route path="/" component={FeedPage} />
        <Route path="/kind/:kind" component={FeedPage} />
      </Router>
    </QueryClientProvider>,
  );
  const api = () => new URL(String((fetchMock.mock.calls.at(-1) as unknown[] | undefined)?.[0] ?? ""), "http://x").searchParams;
  return { api };
}

afterEach(() => vi.unstubAllGlobals());

describe("FeedPage filters", () => {
  it("offers With a picture and With a link (not Top picks or Discover), each turning itself on", async () => {
    renderAt("/kind/book?category=fiction");
    await screen.findByRole("link", { name: "London Falling" });
    expect(screen.getByRole("link", { name: /With a picture/ })).toHaveAttribute("href", "/kind/book?category=fiction&img=1");
    expect(screen.getByRole("link", { name: /With a link/ })).toHaveAttribute("href", "/kind/book?category=fiction&link=1");
    expect(screen.queryByText(/Top picks only/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Discover mode/)).not.toBeInTheDocument();
  });

  it("asks the server for what's on, and a second tap turns it off", async () => {
    const { api } = renderAt("/?img=1&link=1");
    await screen.findByRole("link", { name: "London Falling" });
    expect(api().get("img")).toBe("1");
    expect(api().get("link")).toBe("1");
    const picture = screen.getByRole("link", { name: /With a picture/ });
    expect(picture).toHaveAttribute("aria-pressed", "true");
    expect(picture).toHaveAttribute("href", "/?link=1");
  });

  it("says when nothing passes the filters, with a way back that keeps the type and tag", async () => {
    renderAt("/kind/book?category=fiction&img=1", []);
    expect(await screen.findByText("Nothing matches these filters")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Show everything" })).toHaveAttribute("href", "/kind/book?category=fiction");
  });

  it("puts a line under the filters that follows them, and is the feed's own line with none", async () => {
    renderAt("/kind/book?category=fiction&img=1");
    expect(await screen.findByText(/^Books tagged “Fiction” with a picture — /)).toBeInTheDocument();
  });

  it("shows the feed's own line when nothing is chosen", async () => {
    renderAt("/");
    expect(await screen.findByText(FEED_SUBTITLE)).toBeInTheDocument();
  });
});
