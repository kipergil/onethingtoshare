import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Route, Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import type { FeedResponse, Pick } from "@shared/types";
import FeedPage from "./feed";

vi.mock("@clerk/react", () => ({
  useAuth: () => ({ isSignedIn: false }),
  Show: ({ when, children }: { when: string; children: ReactNode }) => (when === "signed-out" ? <>{children}</> : null),
}));

const pick: Pick = {
  id: "p1", kind: "book", title: "London Falling", creator: null, note: null, link_url: null, image_url: null,
  status: "published", date_created: "2026-12-01T10:00:00Z", date_updated: null,
  member: { id: "m1", username: "freda", display_name: "Freda", avatar_url: null },
};

function renderAt(path: string, picks: Pick[] = [pick], total = picks.length) {
  const body: FeedResponse = { picks, page: 1, hasMore: false, total };
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
  const [p, q = ""] = path.split("?");
  const loc = memoryLocation({ path: p, searchPath: q, record: true });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Router hook={loc.hook} searchHook={loc.searchHook}>
        <Route path="/" component={FeedPage} />
        <Route path="/kind/:kind" component={FeedPage} />
      </Router>
    </QueryClientProvider>,
  );
  const api = () => new URL(String((fetchMock.mock.calls.at(-1) as unknown[] | undefined)?.[0] ?? ""), "http://x").searchParams;
  return { api, loc, fetchMock };
}

const openFilters = () => fireEvent.click(screen.getByRole("button", { name: /Filters/ }));

afterEach(() => vi.unstubAllGlobals());

describe("FeedPage filters", () => {
  it("keeps the tag and flags behind a Filters toggle, closed by default", async () => {
    renderAt("/kind/book");
    await screen.findByRole("link", { name: "London Falling" });
    const toggle = screen.getByRole("button", { name: /Filters/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: /With a picture/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Categories" })).not.toBeInTheDocument();
    openFilters();
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("navigation", { name: "Categories" })).toBeInTheDocument();
    for (const name of [/With a picture/, /With a link/, /Top picks only/]) expect(screen.getByRole("link", { name })).toBeInTheDocument();
  });

  it("starts open, with a count, when one of them is already on", async () => {
    renderAt("/kind/book?category=fiction&link=1");
    await screen.findByRole("link", { name: "London Falling" });
    expect(screen.getByRole("button", { name: /Filters/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByLabelText("2 on")).toBeInTheDocument();
  });

  it("turns a flag on and off in the URL, keeping the type, tag and words", async () => {
    const { api } = renderAt("/kind/book?category=fiction&q=dune&img=1");
    await screen.findByRole("link", { name: "London Falling" });
    expect(api().get("img")).toBe("1");
    expect(api().get("q")).toBe("dune");
    const picture = screen.getByRole("link", { name: /With a picture/ });
    expect(picture).toHaveAttribute("aria-pressed", "true");
    expect(picture).toHaveAttribute("href", "/kind/book?category=fiction&q=dune");
    expect(screen.getByRole("link", { name: /With a link/ })).toHaveAttribute("href", "/kind/book?category=fiction&q=dune&img=1&link=1");
  });

  it("carries the words and flags to another type, but not the tag", async () => {
    renderAt("/kind/book?category=fiction&q=dune&img=1");
    await screen.findByRole("link", { name: "London Falling" });
    expect(screen.getByRole("link", { name: /Movies/ })).toHaveAttribute("href", "/kind/movie?q=dune&img=1");
    expect(screen.getByRole("link", { name: "Everything" })).toHaveAttribute("href", "/?q=dune&img=1");
  });

  it("says when nothing passes the filters, with a way back that keeps the type and tag", async () => {
    renderAt("/kind/book?category=fiction&img=1", []);
    expect(await screen.findByText("Nothing matches these filters")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Show everything" })).toHaveAttribute("href", "/kind/book?category=fiction");
  });

  it("keeps the same headline on a type's feed", async () => {
    renderAt("/kind/book");
    expect(await screen.findByRole("heading", { level: 1, name: "Share what you'd recommend." })).toBeInTheDocument();
  });

  it("counts the results under the filters, naming the type, tag and filters", async () => {
    renderAt("/kind/book?category=fiction&img=1", [pick], 12);
    expect(await screen.findByText("Results (12) books tagged “Fiction” with a picture found")).toBeInTheDocument();
  });

  it("counts everything when nothing is chosen, with no Clear link", async () => {
    renderAt("/", [pick], 2738);
    expect(await screen.findByText("Results (2,738) items found")).toBeInTheDocument();
    expect(screen.queryByText("One pick, one line on why. Find your next favourite in what others pass on.")).toBeNull();
    expect(screen.queryByRole("link", { name: "Clear all" })).toBeNull();
  });
});

describe("FeedPage search", () => {
  afterEach(() => vi.useRealTimers());

  it("reads the words from the URL, asks the server, and says how many match", async () => {
    const { api } = renderAt("/?q=granola", [pick], 27);
    expect(await screen.findByRole("status")).toHaveTextContent("Results (27) items found for “granola”");
    expect(screen.getByRole("searchbox", { name: "Search" })).toHaveValue("granola");
    expect(api().get("q")).toBe("granola");
  });

  it("waits for a pause in typing, then puts the words in the URL", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { loc } = renderAt("/kind/book");
    await screen.findByRole("link", { name: "London Falling" });
    const box = screen.getByRole("searchbox", { name: "Search" });
    fireEvent.change(box, { target: { value: "du" } });
    await act(async () => { vi.advanceTimersByTime(200); });
    fireEvent.change(box, { target: { value: "dune" } });
    await act(async () => { vi.advanceTimersByTime(200); });
    expect(loc.history!.at(-1)).toBe("/kind/book");
    expect(screen.getByRole("status")).toHaveTextContent("Searching…");
    await act(async () => { vi.advanceTimersByTime(150); });
    expect(loc.history!.at(-1)).toBe("/kind/book?q=dune");
  });

  it("clears the words with the cross, keeping the type", async () => {
    const { loc } = renderAt("/kind/book?q=dune&link=1");
    await screen.findByRole("link", { name: "London Falling" });
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByRole("searchbox", { name: "Search" })).toHaveValue("");
    expect(loc.history!.at(-1)).toBe("/kind/book?link=1");
    expect(screen.queryByRole("button", { name: "Clear search" })).not.toBeInTheDocument();
  });

  it("says so when nothing matches the words", async () => {
    renderAt("/?q=zzz", [], 0);
    expect(await screen.findByText("Nothing matches “zzz”")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Results (0) items found for “zzz”");
  });
});
