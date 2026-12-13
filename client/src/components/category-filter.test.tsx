import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PICK_CATEGORIES } from "@shared/categories";
import { CategoryFilter, TAGS_SHOWN } from "./category-tags";

const links = () => within(screen.getByRole("navigation", { name: "Categories" })).getAllByRole("link").map((a) => a.textContent);

describe("CategoryFilter", () => {
  const all = PICK_CATEGORIES.service;

  it("starts short: All, the first few tags and +N more; expanding shows every tag", async () => {
    render(<CategoryFilter kind="service" />);
    expect(links()).toEqual(["All", ...all.slice(0, TAGS_SHOWN).map(([, l]) => l)]);
    await userEvent.click(screen.getByRole("button", { name: `+${all.length - TAGS_SHOWN} more` }));
    expect(links()).toEqual(["All", ...all.map(([, l]) => l)]);
    expect(screen.getByRole("button", { name: "Fewer" }).getAttribute("aria-expanded")).toBe("true");
  });

  it("always shows the chosen tag, even when it's past the first few", () => {
    const [value, label] = all[all.length - 1]!;
    render(<CategoryFilter kind="service" active={value} />);
    expect(links()).toContain(label);
    expect(screen.getByRole("link", { name: label }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("button", { name: `+${all.length - TAGS_SHOWN - 1} more` })).toBeTruthy();
  });
});
