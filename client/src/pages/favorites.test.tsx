import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FavoritesResponse, Pick } from "@shared/types";
import FavoritesPage from "./favorites";

const pick: Pick = {
  id: "p1", kind: "book", title: "London Falling", creator: null, note: null, link_url: null, image_url: null,
  status: "published", date_created: "2026-12-01T10:00:00Z", date_updated: null,
  member: { id: "m1", username: "freda", display_name: "Freda", avatar_url: null },
};

function renderWith(body: FavoritesResponse) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <FavoritesPage />
    </QueryClientProvider>,
  );
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("FavoritesPage", () => {
  it("lists the liked items, each opening its own page", async () => {
    const fetchMock = renderWith({ available: true, picks: [pick], page: 1, hasMore: false, total: 1 });
    expect(await screen.findByRole("link", { name: "London Falling" })).toHaveAttribute("href", "/p/p1");
    expect(screen.getByText("1 item")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/me/favorites?page=1", expect.anything());
  });

  it("points somewhere useful when there's nothing yet", async () => {
    renderWith({ available: true, picks: [], page: 1, hasMore: false, total: 0 });
    expect(await screen.findByText("No favorites yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse the feed" })).toHaveAttribute("href", "/");
  });
});
