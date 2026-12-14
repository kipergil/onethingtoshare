import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PickStepper, sortFromFeed, tagFromFeed } from "./pick-stepper";

describe("tagFromFeed", () => {
  it("takes the tag of the feed the item was opened from, for the same type only", () => {
    expect(tagFromFeed("/kind/place?category=bakery&img=1", "place")).toBe("bakery");
    expect(tagFromFeed("/kind/place?category=bakery", "recipe")).toBeNull();
    expect(tagFromFeed("/kind/place", "place")).toBeNull();
    expect(tagFromFeed("/u/ada", "place")).toBeNull();
    expect(tagFromFeed(null, "place")).toBeNull();
  });
});

describe("sortFromFeed", () => {
  it("takes the order of the feed the item was opened from", () => {
    expect(sortFromFeed("/kind/place?category=bakery&sort=title")).toBe("title");
    expect(sortFromFeed("/?sort=most_liked")).toBe("most_liked");
    expect(sortFromFeed("/?sort=nope")).toBe("best");
    expect(sortFromFeed(null)).toBe("best");
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("PickStepper", () => {
  it("shows Previous and Next at once, greyed out, and turns them on when the neighbours arrive", async () => {
    let answer!: (r: Response) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((r) => (answer = r))));
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <PickStepper id="b" kind="place" />
      </QueryClientProvider>,
    );
    expect(screen.getByRole("button", { name: /Previous/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Next/ })).toBeDisabled();
    await waitFor(() => expect(answer).toBeTypeOf("function"));
    answer(new Response(JSON.stringify({ kind: "place", category: null, prev: { id: "a", title: "Alpha" }, next: null }), { status: 200, headers: { "content-type": "application/json" } }));
    const prev = await screen.findByRole("link", { name: "Previous: Alpha" });
    expect(prev).toHaveAttribute("href", "/p/a");
    expect(screen.getByRole("button", { name: /Next/ })).toBeDisabled();
  });

  it("disappears once it's known there is nothing either side", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ kind: "place", category: null, prev: null, next: null }), { status: 200, headers: { "content-type": "application/json" } })));
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <PickStepper id="b" kind="place" />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.queryByRole("button", { name: /Next/ })).toBeNull());
  });
});
