import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PreviewWall } from "./preview-wall";

describe("PreviewWall", () => {
  it("says how many more there are and leads to join or sign in, back to this page", () => {
    window.history.replaceState(null, "", "/kind/book?q=simit");
    render(<PreviewWall total={2742} shown={25} />);
    expect(screen.getByRole("heading", { name: "2,717 more items to see" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in?redirect=%2Fkind%2Fbook%3Fq%3Dsimit");
    expect(screen.getByRole("link", { name: "Join for free" })).toHaveAttribute("href", "/sign-up?redirect=%2Fkind%2Fbook%3Fq%3Dsimit");
    window.history.replaceState(null, "", "/");
  });

  it("shows nothing when the visitor has already seen everything", () => {
    const { container } = render(<PreviewWall total={12} shown={12} />);
    expect(container).toBeEmptyDOMElement();
  });
});
