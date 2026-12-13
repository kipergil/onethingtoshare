import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import type { FeedResponse, Pick } from "@shared/types";
import SearchPage from "./search";

const pick: Pick = {
  id: "p1", kind: "book", title: "London Falling", creator: null, note: null, link_url: null, image_url: null,
  status: "published", date_created: "2026-12-01T10:00:00Z", date_updated: null,
  member: { id: "m1", username: "freda", display_name: "Freda", avatar_url: null },
};

function renderAt(path: string, picks: Pick[] = [pick]) {
  const body: FeedResponse = { picks, page: 1, hasMore: false } as FeedResponse;
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
  const [p, q = ""] = path.split("?");
  const loc = memoryLocation({ path: p, searchPath: q, record: true });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Router hook={loc.hook} searchHook={loc.searchHook}>
        <SearchPage />
      </Router>
    </QueryClientProvider>,
  );
  const lastApi = () => String((fetchMock.mock.calls.at(-1) as unknown[] | undefined)?.[0] ?? "");
  return { fetchMock, loc, lastApi };
}

afterEach(() => vi.unstubAllGlobals());

describe("SearchPage", () => {
  it("reads a shared search link: words, types, tags and flags all come back on", async () => {
    const { lastApi } = renderAt("/search?q=granola&types=book:fiction&img=1&link=1");
    expect(await screen.findByRole("link", { name: "London Falling" })).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Search words" })).toHaveValue("granola");
    expect(screen.getByRole("button", { name: /Books/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Fiction" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /With a picture/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /Top picks only/ })).toHaveAttribute("aria-pressed", "false");
    const api = new URL(lastApi(), "http://x").searchParams;
    expect(api.get("q")).toBe("granola");
    expect(api.get("show")).toBe("book:fiction");
    expect(api.get("img")).toBe("1");
    expect(api.get("link")).toBe("1");
    expect(api.get("top")).toBeNull();
  });

  it("only offers tags once a type is picked, and picking a type asks the server for it", async () => {
    const { loc, lastApi } = renderAt("/search");
    await screen.findByRole("link", { name: "London Falling" });
    expect(screen.queryByText("Narrow it down")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Books/ }));
    expect(await screen.findByText("Narrow it down")).toBeInTheDocument();
    expect(loc.history.at(-1)).toBe("/search?types=book");
    await waitFor(() => expect(new URL(lastApi(), "http://x").searchParams.get("show")).toBe("book"));
  });

  it("turns a flag on in the URL and the request", async () => {
    const { loc, lastApi } = renderAt("/search");
    await screen.findByRole("link", { name: "London Falling" });
    fireEvent.click(screen.getByRole("button", { name: /With a link/ }));
    expect(loc.history.at(-1)).toBe("/search?link=1");
    await waitFor(() => expect(new URL(lastApi(), "http://x").searchParams.get("link")).toBe("1"));
  });

  it("waits for a pause in typing before searching", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { loc } = renderAt("/search");
      const box = screen.getByRole("searchbox", { name: "Search words" });
      fireEvent.change(box, { target: { value: "gr" } });
      await act(() => vi.advanceTimersByTimeAsync(200));
      fireEvent.change(box, { target: { value: "granola" } });
      await act(() => vi.advanceTimersByTimeAsync(200));
      // Still typing (each key restarts the wait): nothing searched yet, not even the half word.
      expect(loc.history.some((h) => h.includes("q="))).toBe(false);
      await act(() => vi.advanceTimersByTimeAsync(150));
      expect(loc.history.at(-1)).toBe("/search?q=granola");
    } finally {
      vi.useRealTimers();
    }
  });

  it("says so when nothing matches, and Clear all resets everything", async () => {
    const { loc } = renderAt("/search?q=zzz&img=1", []);
    expect(await screen.findByText("Nothing matches")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    expect(loc.history.at(-1)).toBe("/search");
    expect(screen.getByRole("searchbox", { name: "Search words" })).toHaveValue("");
  });
});
