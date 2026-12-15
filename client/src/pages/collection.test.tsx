import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CollectionDetailResponse, CollectionsResponse, FeedResponse, Pick } from "@shared/types";
import { collectionFeedHref } from "@/components/collection-card";
import CollectionPage from "./collection";

const auth = { isLoaded: true, isSignedIn: false };
vi.mock("@clerk/react", () => ({ useAuth: () => auth }));

const summary: CollectionDetailResponse["collection"] = {
  slug: "bakeries",
  emoji: "🥖",
  title: "Bakeries & Patisseries",
  title_tr: "Fırınlar & Pastaneler",
  description: "Bakeries members keep going back to.",
  description_tr: null,
  featured: true,
  count: 89,
  kinds: ["place"],
  covers: [{ kind: "place", image_url: "https://img.example/a.jpg", images: [] }],
  created_at: null,
  search: { show: "place:bakery,place:market", sort: "most_liked" },
};
const pick: Pick = {
  id: "p1", kind: "place", title: "Öz Taş Fırın", creator: null, note: null, link_url: null, image_url: null,
  status: "published", date_created: "2026-12-01T10:00:00Z", date_updated: null,
  member: { id: "m1", username: "freda", display_name: "Freda", avatar_url: null },
};

function renderPage() {
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes("/picks?page=1")) return json({ picks: [pick], page: 1, hasMore: false, total: 89 } satisfies FeedResponse);
    if (url === "/api/collections") return json({ collections: [summary, { ...summary, slug: "honey", title: "Honey Picks" }] } satisfies CollectionsResponse);
    return json({ collection: summary, byKind: [{ kind: "place", count: 89 }] } satisfies CollectionDetailResponse);
  });
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CollectionPage params={{ slug: "bakeries" }} />
    </QueryClientProvider>,
  );
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("CollectionPage", () => {
  it("shows a signed-out visitor the summary and a way in, and never asks for the picks", async () => {
    auth.isSignedIn = false;
    window.history.replaceState(null, "", "/collections/bakeries?q=simit");
    const fetchMock = renderPage();
    expect(await screen.findByRole("heading", { level: 1, name: /Bakeries & Patisseries/ })).toBeInTheDocument();
    expect(screen.getByText("Fırınlar & Pastaneler")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Sign in to see all 89 picks/ })).toHaveAttribute("href", "/sign-in?redirect=%2Fcollections%2Fbakeries%3Fq%3Dsimit");
    expect(screen.getByText("For members")).toBeInTheDocument();
    expect(screen.queryByText("Öz Taş Fırın")).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/picks"))).toBe(false);
    // Other collections to keep browsing.
    expect(await screen.findByRole("link", { name: "Honey Picks" })).toHaveAttribute("href", "/collections/honey");
  });

  it("lists the picks for a member, with the same search in the feed", async () => {
    auth.isSignedIn = true;
    renderPage();
    expect(await screen.findByRole("link", { name: "Öz Taş Fırın" })).toHaveAttribute("href", "/p/p1");
    expect(screen.queryByText("For members")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open in the feed/ })).toHaveAttribute("href", "/?types=place:bakery,place:market&sort=most_liked");
  });

  it("narrows to one of the collection's tags and re-sorts, inside the collection", async () => {
    auth.isSignedIn = true;
    const fetchMock = renderPage();
    await screen.findByRole("link", { name: "Öz Taş Fırın" });
    // Only the collection's own tags are offered.
    const tags = screen.getByRole("group", { name: "Tags" });
    expect(Array.from(tags.querySelectorAll("button")).map((b) => b.textContent)).toEqual(["All places", "Bakery", "Market"]);
    fireEvent.click(screen.getByRole("button", { name: "Market" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/picks?page=1&types=place%3Amarket"), expect.anything()));
    fireEvent.change(screen.getByRole("combobox", { name: /Sort by/ }), { target: { value: "title" } });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("types=place%3Amarket&sort=title"), expect.anything()));
    expect(screen.getByRole("button", { name: "Clear all" })).toBeInTheDocument();
  });
});

describe("collectionFeedHref", () => {
  it("turns a collection's search into the feed's own address", () => {
    expect(collectionFeedHref({ q: "lidl", sort: "most_liked" })).toBe("/?q=lidl&sort=most_liked");
    expect(collectionFeedHref({ show: "place:shop,place:market" })).toBe("/?types=place:shop,place:market");
    expect(collectionFeedHref({ show: "recipe:dessert", img: true })).toBe("/kind/recipe?category=dessert&img=1");
  });
});
