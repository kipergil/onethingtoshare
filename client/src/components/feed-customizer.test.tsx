import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PICK_KINDS } from "@shared/enums";
import { FeedCustomizer, startingSelection, toggleKind, toggleTag } from "./feed-customizer";

describe("feed choice helpers", () => {
  it("starts from everything when nothing is saved", () => {
    expect(Object.keys(startingSelection([]))).toEqual([...PICK_KINDS]);
    expect(startingSelection(["movie", "book:fiction"])).toEqual({ movie: [], book: ["fiction"] });
  });
  it("hiding a kind forgets its tags; showing it again shows all of it", () => {
    const hidden = toggleKind({ book: ["fiction"] }, "book");
    expect(hidden).toEqual({});
    expect(toggleKind(hidden, "book")).toEqual({ book: [] });
  });
  it("tags narrow a kind and widen it again", () => {
    const narrowed = toggleTag({ book: [] }, "book", "fiction");
    expect(narrowed).toEqual({ book: ["fiction"] });
    expect(toggleTag(narrowed, "book", "fiction")).toEqual({ book: [] });
  });
});

describe("FeedCustomizer", () => {
  it("saves the chosen kinds and tags", async () => {
    const onSave = vi.fn();
    render(<FeedCustomizer saved={["movie", "book", "recipe"]} onSave={onSave} onClose={() => {}} />);
    expect(screen.getByText("3 of 11 types")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("switch", { name: /Movies/ })); // hide movies
    await userEvent.click(screen.getByRole("switch", { name: /Clothing/ })); // show clothing
    await userEvent.click(screen.getByRole("button", { name: "Choose Books tags" }));
    await userEvent.click(screen.getByRole("button", { name: "Fiction" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(["book:fiction", "clothing", "recipe"]);
  });

  it("won't save an empty feed, and can go back to everything", async () => {
    const onSave = vi.fn();
    render(<FeedCustomizer saved={["movie"]} onSave={onSave} onClose={() => {}} />);
    await userEvent.click(screen.getByRole("switch", { name: /Movies/ }));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Show everything" }));
    expect(onSave).toHaveBeenCalledWith([]);
  });
});
