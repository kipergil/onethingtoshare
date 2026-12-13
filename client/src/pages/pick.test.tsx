import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Pick } from "@shared/types";
import { CategoryTags } from "@/components/category-tags";
import { PickCard } from "@/components/pick-card";
import { galleryOf, hostOf } from "./pick";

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
      `/api/images/${ID}?w=1600`,
      `/api/images/${ID2}?w=1600`,
    ]);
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
    expect(screen.getByRole("link", { name: /Freda/ })).toHaveAttribute("href", "/u/freda");
  });
  it("shows the whole cover image rather than a crop", () => {
    const { container } = render(<PickCard pick={base} index={1} />);
    const shown = container.querySelector("img:not([aria-hidden])");
    expect(shown).toHaveClass("object-contain");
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
