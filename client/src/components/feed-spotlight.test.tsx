import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  CollectionSummary,
  FeedSectionsResponse,
  Pick,
} from "@shared/types";
import { FeedSpotlight, latestCollections } from "./feed-spotlight";

const pick = (id: string, over: Partial<Pick> = {}): Pick => ({
  id,
  kind: "place",
  title: `Place ${id}`,
  creator: null,
  note: null,
  link_url: null,
  image_url: null,
  status: "published",
  date_created: new Date(Date.now() - 2 * 3600_000).toISOString(),
  date_updated: null,
  member: {
    id: "m1",
    username: "freda",
    display_name: "Freda",
    avatar_url: null,
  },
  ...over,
});
const item = (id: string, likes = 0, comments = 0) => ({
  pick: pick(id),
  likes,
  comments,
});

const collection = (
  slug: string,
  created: string | null,
  count = 3,
  over: Partial<CollectionSummary> = {},
): CollectionSummary => ({
  slug,
  emoji: "🥐",
  title: `Collection ${slug}`,
  title_tr: null,
  description: null,
  description_tr: null,
  featured: false,
  count,
  kinds: ["place"],
  covers: [],
  search: {} as CollectionSummary["search"],
  created_at: created,
  ...over,
});

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

function renderWith(
  body: FeedSectionsResponse | null,
  collections: CollectionSummary[] = [],
) {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes("/collections")) return json({ collections });
    return body ? json(body) : new Response("{}", { status: 500 });
  });
  vi.stubGlobal("fetch", fetchMock);
  const ui = render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <FeedSpotlight />
    </QueryClientProvider>,
  );
  return { fetchMock, ...ui };
}

afterEach(() => vi.unstubAllGlobals());

describe("FeedSpotlight", () => {
  it("opens on trending, ranked, with this week's likes and comments", async () => {
    const { fetchMock } = renderWith({
      trending: [item("a", 41, 9), item("b", 36)],
      fresh: [item("n")],
      loved: [],
    });
    const link = await screen.findByRole("link", { name: "Place a" });
    expect(link).toHaveAttribute("href", "/p/a");
    expect(screen.getByRole("tab", { name: "Trending" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const rows = within(screen.getByRole("tabpanel")).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("1")).toBeInTheDocument();
    expect(within(rows[0]).getByLabelText("41 likes")).toBeInTheDocument();
    expect(within(rows[0]).getByLabelText("9 comments")).toBeInTheDocument();
    expect(within(rows[1]).queryByLabelText(/comments/)).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/feed/sections",
      expect.anything(),
    );
  });

  it("switches lists with the tabs and the arrow keys", async () => {
    renderWith({ trending: [item("a", 3)], fresh: [item("n")], loved: [] }, [
      collection("bakeries", "2026-12-01"),
    ]);
    await screen.findByRole("link", { name: "Place a" });
    fireEvent.click(screen.getByRole("tab", { name: "New" }));
    expect(screen.getByRole("link", { name: "Place n" })).toBeInTheDocument();
    expect(screen.getByText("2h")).toBeInTheDocument();
    expect(screen.queryByText("1")).toBeNull(); // new isn't ranked
    fireEvent.keyDown(screen.getByRole("tab", { name: "New" }), {
      key: "ArrowRight",
    });
    expect(screen.getByRole("tab", { name: "Collections" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tab", { name: "Collections" })).toHaveFocus();
    expect(
      screen.getByRole("link", { name: "Collection bakeries" }),
    ).toHaveAttribute("href", "/collections/bakeries");
  });

  it("leaves out an empty list's tab", async () => {
    renderWith({ trending: [item("a")], fresh: [item("n")], loved: [] }, []);
    await screen.findByRole("link", { name: "Place a" });
    await vi.waitFor(() =>
      expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual([
        "Trending",
        "New",
      ]),
    );
  });

  it("shows the newest collections, newest first, with their pick counts", async () => {
    renderWith({ trending: [item("a")], fresh: [item("n")], loved: [] }, [
      collection("old", "2026-01-05", 4),
      collection("new", "2026-12-10", 1),
      collection("empty", "2026-12-12", 0),
      collection("mid", "2026-06-01", 7),
    ]);
    await screen.findByRole("link", { name: "Place a" });
    fireEvent.click(await screen.findByRole("tab", { name: "Collections" }));
    const links = within(screen.getByRole("tabpanel"))
      .getAllByRole("link")
      .map((a) => a.getAttribute("href"));
    expect(links).toEqual([
      "/collections/new",
      "/collections/mid",
      "/collections/old",
    ]);
    expect(screen.getByText("1 pick")).toBeInTheDocument();
    expect(screen.getByText("7 picks")).toBeInTheDocument();
  });

  it("ranks latest collections by date, skipping empty ones, capped at six", () => {
    const list = Array.from({ length: 8 }, (_, i) =>
      collection(`c${i}`, `2026-0${(i % 9) + 1}-01`),
    );
    const got = latestCollections([
      ...list,
      collection("nothing", "2027-01-01", 0),
    ]);
    expect(got).toHaveLength(6);
    expect(got[0].slug).toBe("c7");
    expect(got.some((c) => c.slug === "nothing")).toBe(false);
  });

  it("shows nothing when every list is empty or the request fails", async () => {
    const empty = renderWith({ trending: [], fresh: [], loved: [] }, []);
    await vi.waitFor(() => expect(empty.container).toBeEmptyDOMElement());
    empty.unmount();
    const failed = renderWith(null);
    await vi.waitFor(() => expect(failed.container).toBeEmptyDOMElement());
  });
});
