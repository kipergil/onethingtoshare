import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Pick, SimilarResponse } from "@shared/types";
import { SimilarPicks } from "./similar-picks";

const pick = (id: string, over: Partial<Pick> = {}): Pick => ({
  id, kind: "book", title: `Book ${id}`, creator: "Ann Author", note: null, link_url: null, image_url: null,
  status: "published", date_created: "2026-12-01T10:00:00Z", date_updated: null,
  member: { id: "m1", username: "freda", display_name: "Freda", avatar_url: null }, ...over,
});

function renderWith(body: SimilarResponse) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
  const ui = render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SimilarPicks pickId="p1" />
    </QueryClientProvider>,
  );
  return { fetchMock, ...ui };
}

afterEach(() => vi.unstubAllGlobals());

describe("SimilarPicks", () => {
  it("lists the similar picks, each opening its own page", async () => {
    const { fetchMock } = renderWith({ picks: [pick("a"), pick("b", { image_url: "https://img.example.com/b.jpg" })] });
    expect(await screen.findByRole("link", { name: "Book a" })).toHaveAttribute("href", "/p/a");
    expect(screen.getByRole("heading", { name: "More like this" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getAllByText("Author: Ann Author · @freda")).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledWith("/api/picks/p1/similar", expect.anything());
  });

  it("shows nothing when there's nothing similar", async () => {
    const { container, fetchMock } = renderWith({ picks: [] });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});

describe("SimilarPicks loading", () => {
  it("waits until the section is near the screen before asking", async () => {
    let fire: (hit: boolean) => void = () => undefined;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(cb: (e: Array<{ isIntersecting: boolean }>) => void) {
          fire = (hit) => cb([{ isIntersecting: hit }]);
        }
        observe() {}
        disconnect() {}
      },
    );
    const { fetchMock } = renderWith({ picks: [pick("a")] });
    expect(screen.getByRole("heading", { name: "More like this" })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchMock).not.toHaveBeenCalled();
    act(() => fire(true));
    expect(await screen.findByRole("link", { name: "Book a" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
