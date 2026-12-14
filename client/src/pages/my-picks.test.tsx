import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MyPicksResponse, Pick } from "@shared/types";
import { myPicksPath } from "@/lib/queries";
import MyPicksPage from "./my-picks";

const pick: Pick = {
  id: "p1", kind: "book", title: "London Falling", creator: null, note: null, link_url: null, image_url: null,
  status: "published", date_created: "2026-12-01T10:00:00Z", date_updated: null,
  member: { id: "m1", username: "ada", display_name: "Ada", avatar_url: null },
};

function renderWith(body: MyPicksResponse) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MyPicksPage />
    </QueryClientProvider>,
  );
  return fetchMock;
}
const urls = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => String(c[0]));

afterEach(() => vi.unstubAllGlobals());

describe("myPicksPath", () => {
  it("sends only the filters that are set, with trimmed words", () => {
    expect(myPicksPath({}, 1)).toBe("/me/picks?page=1");
    expect(myPicksPath({ kind: "book", status: "draft", q: "  dune " }, 2)).toBe("/me/picks?kind=book&status=draft&q=dune&page=2");
    expect(myPicksPath({ q: "   " }, 1)).toBe("/me/picks?page=1");
  });
});

describe("MyPicksPage", () => {
  it("is one list of the member's items, with no per-type tiles", async () => {
    renderWith({ picks: [pick], page: 1, hasMore: false, total: 1, counts: { book: 1 } });
    expect(await screen.findByRole("link", { name: "London Falling" })).toHaveAttribute("href", "/p/p1");
    expect(screen.getByText("1 item")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Add another|^Share$/ })).toBeNull();
    // The type menu shows where they have things.
    expect(screen.getByRole("option", { name: "Books (1)" })).toBeInTheDocument();
  });

  it("narrows by type, status and words, and clears back to everything", async () => {
    const fetchMock = renderWith({ picks: [pick], page: 1, hasMore: false, total: 1, counts: { book: 1 } });
    await screen.findByRole("link", { name: "London Falling" });
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Type" }), "book");
    await userEvent.click(screen.getByRole("radio", { name: "Drafts" }));
    await userEvent.type(screen.getByRole("searchbox", { name: "Search your things" }), "dune");
    await waitFor(() => expect(urls(fetchMock)).toContain("/api/me/picks?kind=book&status=draft&q=dune&page=1"));
    expect(screen.getByRole("radio", { name: "Drafts" })).toHaveAttribute("aria-checked", "true");
    await userEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByRole("searchbox", { name: "Search your things" })).toHaveValue("");
    expect(screen.getByRole("radio", { name: "All" })).toHaveAttribute("aria-checked", "true");
  });

  it("says so when nothing matches the filters", async () => {
    renderWith({ picks: [], page: 1, hasMore: false, total: 0, counts: {} });
    await userEvent.click(await screen.findByRole("radio", { name: "Drafts" }));
    expect(await screen.findByText("Nothing matches")).toBeInTheDocument();
  });
});
