import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OurProjects } from "./our-projects";

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));

describe("OurProjects", () => {
  it("renders the configured heading and a link per visible project", () => {
    render(<OurProjects />);
    expect(
      screen.getByRole("heading", { name: "Kendi projelerimiz" }),
    ).toBeTruthy();
    const links = screen.getAllByRole("link", { name: /Aç/ });
    expect(links.length).toBe(10);
    for (const a of links) {
      expect(a.getAttribute("target")).toBe("_blank");
      expect(a.getAttribute("rel")).toContain("noopener");
    }
  });

  it("renders the Ko-fi card with its label", () => {
    render(<OurProjects />);
    expect(
      screen.getByRole("link", { name: /Ko-fi/ }).getAttribute("href"),
    ).toBe("https://ko-fi.com/kipergil");
  });
});
