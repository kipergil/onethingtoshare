import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Route, Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import type { FeedResponse, FeedSectionsResponse, Pick } from "@shared/types";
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
  const sections: FeedSectionsResponse = { trending: [{ pick: { ...pick, id: "t1", title: "Trending one" }, likes: 4, comments: 1 }], fresh: [], loved: [] };
  const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });
  const fetchMock = vi.fn(async (url: string) => json(String(url).startsWith("/api/feed/sections") ? sections : body));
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
  // The last feed request (the spotlight asks separately).
  const api = () => {
    const feedCalls = fetchMock.mock.calls.map((c) => String(c[0])).filter((u) => !u.startsWith("/api/feed/sections"));
    return new URL(feedCalls.at(-1) ?? "", "http://x").searchParams;
  };
  return { api, loc, fetchMock };
}

const openFilters = () => fireEvent.click(screen.getByRole("button", { name: /Filters/ }));
const check = (name: string) => fireEvent.click(screen.getByRole("checkbox", { name }));
const facet = (name: string) => fireEvent.click(screen.getByRole("tab", { name: new RegExp(`^${name}`) }));

afterEach(() => vi.unstubAllGlobals());

describe("FeedPage filters", () => {
  it("opens a sheet with Type, Tags and Only show, starting from what the page shows", async () => {
    renderAt("/kind/book");
    await screen.findByRole("link", { name: "London Falling" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    openFilters();
    const dialog = await screen.findByRole("dialog", { name: "Filters" });
    expect(dialog).toBeInTheDocument();
    for (const name of [/^Type/, /^Tags/, /^Only show/]) expect(screen.getByRole("tab", { name })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Books" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("checkbox", { name: "Places" })).toHaveAttribute("aria-checked", "false");
  });

  it("applies several types, tags and flags at once, and asks the server for all of them", async () => {
    const { loc, api } = renderAt("/");
    await screen.findByRole("link", { name: "London Falling" });
    openFilters();
    check("Places");
    check("Recipes");
    facet("Tags");
    check("Italian");
    check("Quick & easy");
    facet("Only show");
    fireEvent.click(screen.getByRole("switch", { name: /With a picture/ }));
    fireEvent.click(await screen.findByRole("button", { name: /^Show 1 thing/ }));
    expect(loc.history!.at(-1)).toBe("/?types=place,recipe:italian,recipe:quick&img=1");
    await waitFor(() => expect(api().get("show")).toBe("place,recipe:italian,recipe:quick"));
    expect(api().get("img")).toBe("1");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("drops the changes when the sheet is closed", async () => {
    const { loc } = renderAt("/kind/book");
    await screen.findByRole("link", { name: "London Falling" });
    openFilters();
    check("Places");
    fireEvent.click(screen.getByRole("button", { name: "Close filters" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(loc.history!.at(-1)).toBe("/kind/book");
  });

  it("clears everything in the sheet but the words", async () => {
    const { loc } = renderAt("/?types=place,recipe:italian&q=tea&top=1");
    await screen.findByRole("link", { name: "London Falling" });
    openFilters();
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    fireEvent.click(screen.getByRole("button", { name: /^Show/ }));
    expect(loc.history!.at(-1)).toBe("/?q=tea");
  });

  it("shows a type's tags, and every type's when none is picked", async () => {
    renderAt("/kind/book");
    await screen.findByRole("link", { name: "London Falling" });
    openFilters();
    facet("Tags");
    expect(screen.getByRole("region", { name: "Books tags" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Places tags" })).not.toBeInTheDocument();
    facet("Type");
    check("Books");
    facet("Tags");
    expect(screen.getByRole("region", { name: "Places tags" })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Find a tag" }), { target: { value: "bake" } });
    expect(screen.getAllByRole("checkbox").map((c) => c.textContent)).toEqual(["Bakery", "Bakery"]);
  });

  it("counts what's on next to Filters", async () => {
    renderAt("/kind/book?category=fiction&link=1");
    await screen.findByRole("link", { name: "London Falling" });
    expect(screen.getByLabelText("2 on")).toBeInTheDocument();
  });

  it("lists what's applied as pills, each removing only itself", async () => {
    renderAt("/?types=place,recipe:italian&img=1");
    await screen.findByRole("link", { name: "London Falling" });
    expect(screen.getByRole("link", { name: "Remove Places" })).toHaveAttribute("href", "/kind/recipe?category=italian&img=1");
    expect(screen.getByRole("link", { name: "Remove Italian · Recipes" })).toHaveAttribute("href", "/?types=place,recipe&img=1");
    expect(screen.getByRole("link", { name: "Remove With a picture" })).toHaveAttribute("href", "/?types=place,recipe:italian");
    expect(screen.getByRole("link", { name: "Clear all" })).toHaveAttribute("href", "/");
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

describe("FeedPage spotlight", () => {
  it("shows trending, new and collections above the plain feed", async () => {
    renderAt("/");
    await screen.findByRole("link", { name: "London Falling" });
    expect(await screen.findByRole("link", { name: "Trending one" })).toHaveAttribute("href", "/p/t1");
    expect(screen.getByRole("heading", { name: "This week on Oburpedia" })).toBeInTheDocument();
  });

  it("steps aside once someone filters or searches", async () => {
    const { fetchMock } = renderAt("/?types=place,book");
    await screen.findByRole("link", { name: "London Falling" });
    expect(screen.queryByRole("heading", { name: "This week on Oburpedia" })).toBeNull();
    expect(fetchMock.mock.calls.some((c) => String(c[0]).startsWith("/api/feed/sections"))).toBe(false);
  });
});
