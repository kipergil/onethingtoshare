import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProjectGrid } from "./our-projects";

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));

describe("ProjectGrid", () => {
  it("renders a link per visible project, each in a new tab", () => {
    render(<ProjectGrid />);
    const links = screen.getAllByRole("link", { name: /Open/ });
    expect(links.length).toBe(10);
    for (const a of links) {
      expect(a.getAttribute("target")).toBe("_blank");
      expect(a.getAttribute("rel")).toContain("noopener");
    }
  });

  it("renders the Ko-fi card", () => {
    render(<ProjectGrid />);
    expect(
      screen.getByRole("link", { name: /Ko-fi/ }).getAttribute("href"),
    ).toBe("https://ko-fi.com/kipergil");
  });
});
