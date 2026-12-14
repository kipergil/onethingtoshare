import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Pick } from "@shared/types";
import { CategoryTags } from "@/components/category-tags";
import { PickCard } from "@/components/pick-card";
import { FindIt, galleryOf, hostOf } from "./pick";

const ID = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";
const base: Pick = {
  id: "p1",
  kind: "movie",
  title: "Past Lives",
  creator: "Celine Song",
  note: "Watch it",
  link_url: "https://letterboxd.com/film/past-lives/",
  image_url: "https://img.example.com/p.jpg",
  status: "published",
  date_created: "2026-12-01T10:00:00Z",
  date_updated: null,
  member: { id: "m1", username: "freda", display_name: "Freda", avatar_url: null, bio: null },
};

describe("galleryOf", () => {
  it("shows every uploaded photo, in order, before the link's picture", () => {
    expect(galleryOf({ ...base, images: [ID, ID2] }).map((g) => g.full)).toEqual([
      `/api/images/${ID}?w=960`,
      `/api/images/${ID2}?w=960`,
    ]);
    // Each upload offers three widths; the browser takes the one that fits the screen.
    expect(galleryOf({ ...base, images: [ID] })[0].srcSet).toBe(
      `/api/images/${ID}?w=480 480w, /api/images/${ID}?w=960 960w, /api/images/${ID}?w=1600 1600w`,
    );
  });
  it("falls back to the link's picture, and to nothing", () => {
    expect(galleryOf(base).map((g) => g.full)).toEqual(["https://img.example.com/p.jpg"]);
    expect(galleryOf({ ...base, image_url: null })).toEqual([]);
  });
});

describe("hostOf", () => {
  it("shortens a link to its site", () => {
    expect(hostOf("https://www.example.com/a/b")).toBe("example.com");
  });
});

describe("PickCard", () => {
  it("opens the pick's own page, and keeps the member link separate", () => {
    render(<PickCard pick={base} index={1} />);
    expect(screen.getByRole("link", { name: "Past Lives" })).toHaveAttribute("href", "/p/p1");
    expect(screen.getByRole("link", { name: "@freda" })).toHaveAttribute("href", "/u/freda");
  });
  it("shows the whole cover image rather than a crop", () => {
    const { container } = render(<PickCard pick={base} index={1} />);
    const shown = container.querySelector("img:not([aria-hidden])");
    expect(shown).toHaveClass("object-contain");
  });
  it("has no cover area at all when there is no picture", () => {
    render(<PickCard pick={{ ...base, image_url: null, images: [] }} />);
    expect(screen.queryByTestId("card-cover")).toBeNull();
    expect(screen.getByText("Past Lives")).toBeInTheDocument();
  });
  it("uses an uploaded photo as the cover even without a link picture", () => {
    render(<PickCard pick={{ ...base, image_url: null, images: [ID] }} />);
    expect(screen.getByTestId("card-cover")).toBeInTheDocument();
  });
  it("drops the cover area when the picture fails to load", () => {
    const { container } = render(<PickCard pick={base} />);
    expect(screen.getByTestId("card-cover")).toBeInTheDocument();
    fireEvent.error(container.querySelector("img:not([aria-hidden])")!);
    expect(screen.queryByTestId("card-cover")).toBeNull();
  });
  it("shows only the @username, linking to their profile — not their name or picture", () => {
    render(<PickCard pick={base} />);
    const link = screen.getByRole("link", { name: "@freda" });
    expect(link).toHaveAttribute("href", "/u/freda");
    expect(screen.queryByText("Freda")).toBeNull();
  });
  it("moves the Draft label into the card body when there is no cover", () => {
    render(<PickCard pick={{ ...base, image_url: null, status: "draft" }} />);
    expect(screen.getByText("Draft")).not.toHaveClass("absolute");
  });
});

describe("PickCard — what it shows", () => {
  afterEach(() => vi.restoreAllMocks());

  it("shows the kind and tags under the cover, the full @username, the maker's label and the date", () => {
    const long = { ...base, member: { ...base.member, username: "freda-with-a-really-long-username", display_name: "Freda Kahlo-Rivera" }, categories: ["drama"] };
    const { container } = render(<PickCard pick={long} />);
    const card = container.querySelector("article")!;
    const order = [...card.querySelectorAll("img:not([aria-hidden]), span, h3")].map((el) => el.tagName + ":" + (el.textContent ?? ""));
    const cover = order.findIndex((t) => t.startsWith("IMG"));
    const kind = order.findIndex((t) => t === "SPAN:Movie");
    const title = order.findIndex((t) => t.startsWith("H3"));
    expect(cover).toBeLessThan(kind);
    expect(kind).toBeLessThan(title);
    expect(within(card).getByText("Drama")).toBeInTheDocument();
    expect(within(card).queryByText("Freda Kahlo-Rivera")).toBeNull();
    expect(within(card).getByText("@freda-with-a-really-long-username")).toBeInTheDocument();
    expect(within(card).getByText(/Director:/)).toBeInTheDocument();
    expect(within(card).getByText("1 Dec 2026")).toBeInTheDocument();
  });

  it("cuts a long note short with more/less, without opening the pick", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) {
      return this.tagName === "P" && this.className.includes("line-clamp") ? 200 : 40;
    });
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(60);
    const note = "A long note. ".repeat(40).trim();
    render(<PickCard pick={{ ...base, note }} />);
    const more = screen.getByRole("button", { name: "more" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(more);
    expect(screen.getByRole("button", { name: "less" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(note).className).not.toContain("line-clamp");
    await userEvent.click(screen.getByRole("button", { name: "less" }));
    expect(screen.getByText(note).className).toContain("line-clamp-3");
    expect(window.location.pathname).not.toBe("/p/p1");
  });

  it("offers no more/less for a note that fits", () => {
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(40);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(60);
    render(<PickCard pick={base} />);
    expect(screen.queryByRole("button", { name: /more|less/ })).not.toBeInTheDocument();
  });
});

describe("category tags", () => {
  it("show on a card as text, at most three and a count", () => {
    render(<PickCard pick={{ ...base, categories: ["drama", "romance", "comedy", "war"] }} index={1} />);
    expect(screen.getByText("Drama")).toBeInTheDocument();
    expect(screen.queryByText("War")).not.toBeInTheDocument();
    expect(screen.getByText("+1")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Drama" })).not.toBeInTheDocument();
  });
  it("link to the kind's feed for that category on the item page", () => {
    render(<CategoryTags kind="movie" categories={["scifi"]} linked />);
    expect(screen.getByRole("link", { name: "Sci-fi" })).toHaveAttribute("href", "/kind/movie?category=scifi");
  });
});

describe("FindIt", () => {
  it("groups Open Original with the kind's quick search, both opening in a new tab", () => {
    render(<FindIt pick={base} />);
    const section = screen.getByRole("region", { name: "Find it" });
    expect(within(section).getByRole("link", { name: /Open Original/ })).toHaveAttribute("href", base.link_url);
    const imdb = within(section).getByRole("link", { name: "IMDb" });
    expect(imdb).toHaveAttribute("href", "https://www.imdb.com/find/?q=Past%20Lives&s=tt");
    expect(imdb).toHaveAttribute("target", "_blank");
  });

  it("shows just the quick search when there's no link, and nothing when both would go to the same place", () => {
    render(<FindIt pick={{ ...base, kind: "place", title: "Çiya", creator: "Kadıköy", link_url: null }} />);
    expect(screen.queryByRole("link", { name: /Open Original/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Google Maps" })).toBeInTheDocument();
    cleanup();
    const { container } = render(<FindIt pick={{ ...base, link_url: null, kind: "movie" }} />);
    expect(container).not.toBeEmptyDOMElement();
    cleanup();
    render(<FindIt pick={{ ...base, link_url: "https://www.imdb.com/title/tt1/" }} />);
    expect(screen.getByRole("link", { name: /Open Original/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "IMDb" })).toBeNull();
  });
});
