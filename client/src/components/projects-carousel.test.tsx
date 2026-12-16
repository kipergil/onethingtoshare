import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PROMO, promoContent } from "@shared/promo";
import { ProjectsCarousel } from "./projects-carousel";

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("wouter", () => ({
  Link: ({ children }: { children: React.ReactNode }) => (
    <a href="/projects">{children}</a>
  ),
}));

const projects = promoContent(PROMO)!.projects;

describe("ProjectsCarousel", () => {
  it("shows one card at a time, starting with the first project", () => {
    render(<ProjectsCarousel />);
    expect(screen.getByText(projects[0].title)).toBeTruthy();
    expect(screen.queryByText(projects[1].title)).toBeNull();
    expect(screen.getByText(`1 / ${projects.length}`)).toBeTruthy();
  });

  it("moves forward with the next arrow and wraps from the last card to the first", () => {
    render(<ProjectsCarousel />);
    const next = screen.getByRole("button", { name: "Sonraki proje" });
    fireEvent.click(next);
    expect(screen.getByText(projects[1].title)).toBeTruthy();
    expect(screen.queryByText(projects[0].title)).toBeNull();
    for (let k = 1; k < projects.length; k++) fireEvent.click(next);
    expect(screen.getByText(projects[0].title)).toBeTruthy();
  });

  it("moves back with the previous arrow, wrapping from the first card to the last", () => {
    render(<ProjectsCarousel />);
    fireEvent.click(screen.getByRole("button", { name: "Önceki proje" }));
    expect(screen.getByText(projects[projects.length - 1].title)).toBeTruthy();
  });

  it("follows the arrow keys when the carousel has focus", () => {
    render(<ProjectsCarousel />);
    const region = screen.getByRole("region", { name: "Kendi projelerimiz" });
    fireEvent.keyDown(region, { key: "ArrowRight" });
    expect(screen.getByText(projects[1].title)).toBeTruthy();
    fireEvent.keyDown(region, { key: "ArrowLeft" });
    expect(screen.getByText(projects[0].title)).toBeTruthy();
  });

  it("jumps to a card when its dot is pressed", () => {
    render(<ProjectsCarousel />);
    fireEvent.click(
      screen.getByRole("tab", { name: `3. ${projects[2].title}` }),
    );
    expect(screen.getByText(projects[2].title)).toBeTruthy();
  });
});
