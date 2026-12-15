import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { emptySearch } from "@/lib/feed-search";
import { FilterSheet } from "./filter-sheet";

describe("FilterSheet sort", () => {
  it("picks an order in the draft, counts it as a choice, and Clear all puts it back to best", async () => {
    const onDraft = vi.fn();
    const { rerender } = render(<FilterSheet open onOpenChange={() => {}} draft={emptySearch()} onDraft={onDraft} onApply={() => {}} />);
    expect(screen.getByRole("button", { name: "Clear all" })).toBeDisabled();
    await userEvent.click(screen.getByRole("tab", { name: /Sort by/ }));
    expect(screen.getByRole("radio", { name: "Best first" })).toHaveAttribute("aria-checked", "true");
    await userEvent.click(screen.getByRole("radio", { name: "Most liked" }));
    expect(onDraft).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "most_liked" }));

    rerender(<FilterSheet open onOpenChange={() => {}} draft={{ ...emptySearch(), sort: "most_liked" }} onDraft={onDraft} onApply={() => {}} />);
    expect(screen.getByRole("radio", { name: "Most liked" })).toHaveAttribute("aria-checked", "true");
    await userEvent.click(screen.getByRole("button", { name: "Clear all" }));
    expect(onDraft).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "best" }));
  });
});
