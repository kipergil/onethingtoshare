import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Pick } from "@shared/types";
import { DiscoverDeck } from "./discover-deck";

const pick = (id: string, title: string): Pick => ({
  id,
  kind: "movie",
  title,
  creator: null,
  note: null,
  link_url: null,
  image_url: null,
  categories: [],
  my_one: [],
  former_my_one: [],
  status: "published",
  date_created: "2026-12-01T10:00:00Z",
  date_updated: null,
  member: { id: "m2", username: "bob", display_name: "Bob", avatar_url: null },
});

function Harness({ picks, initialSkips = [], onLike, onUnlike, onSkips }: {
  picks: Pick[];
  initialSkips?: string[];
  onLike: (id: string) => Promise<unknown>;
  onUnlike: (id: string) => Promise<unknown>;
  onSkips?: (s: string[]) => void;
}) {
  const [skips, setSkips] = useState(initialSkips);
  return (
    <DiscoverDeck
      picks={picks}
      skips={skips}
      onSkipsChange={(s) => {
        setSkips(s);
        onSkips?.(s);
      }}
      onLike={onLike}
      onUnlike={onUnlike}
      empty={<p>All done</p>}
    />
  );
}

const top = () => screen.getByTestId("discover-card").querySelector("h2")?.textContent;

describe("DiscoverDeck", () => {
  it("shows one pick at a time; like sends it to the server, skip remembers it", async () => {
    const onLike = vi.fn().mockResolvedValue({});
    const onSkips = vi.fn();
    render(<Harness picks={[pick("a", "Alpha"), pick("b", "Bravo"), pick("c", "Charlie")]} onLike={onLike} onUnlike={vi.fn()} onSkips={onSkips} />);
    expect(top()).toBe("Alpha");
    expect(screen.getByText("3")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Like" }));
    expect(onLike).toHaveBeenCalledWith("a");
    await waitFor(() => expect(top()).toBe("Bravo"));
    await userEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onSkips).toHaveBeenLastCalledWith(["b"]);
    await waitFor(() => expect(top()).toBe("Charlie"));
  });

  it("arrow keys decide too: → likes, ← skips", async () => {
    const onLike = vi.fn().mockResolvedValue({});
    const onSkips = vi.fn();
    render(<Harness picks={[pick("a", "Alpha"), pick("b", "Bravo")]} onLike={onLike} onUnlike={vi.fn()} onSkips={onSkips} />);
    await userEvent.keyboard("{ArrowLeft}");
    expect(onSkips).toHaveBeenLastCalledWith(["a"]);
    await waitFor(() => expect(top()).toBe("Bravo"));
    await userEvent.keyboard("{ArrowRight}");
    expect(onLike).toHaveBeenCalledWith("b");
    await waitFor(() => expect(screen.getByText("All done")).toBeTruthy());
  });

  it("leaves out picks skipped before", () => {
    render(<Harness picks={[pick("a", "Alpha"), pick("b", "Bravo")]} initialSkips={["a"]} onLike={vi.fn()} onUnlike={vi.fn()} />);
    expect(top()).toBe("Bravo");
  });

  it("undo brings back the last pick: a skip is forgotten, a like is taken back", async () => {
    const onUnlike = vi.fn().mockResolvedValue({});
    const onSkips = vi.fn();
    render(<Harness picks={[pick("a", "Alpha"), pick("b", "Bravo")]} onLike={vi.fn().mockResolvedValue({})} onUnlike={onUnlike} onSkips={onSkips} />);
    expect((screen.getByRole("button", { name: "Undo" }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Skip" }));
    await userEvent.click(screen.getByRole("button", { name: /Undo skip on Alpha/ }));
    expect(onSkips).toHaveBeenLastCalledWith([]);
    await waitFor(() => expect(top()).toBe("Alpha"));
    await userEvent.click(screen.getByRole("button", { name: "Like" }));
    await userEvent.click(screen.getByRole("button", { name: /Undo like on Alpha/ }));
    expect(onUnlike).toHaveBeenCalledWith("a");
    await waitFor(() => expect(top()).toBe("Alpha"));
  });

  it("a like the server refuses puts the card back and says so", async () => {
    const onLike = vi.fn().mockRejectedValue(new Error("nope"));
    render(<Harness picks={[pick("a", "Alpha"), pick("b", "Bravo")]} onLike={onLike} onUnlike={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Like" }));
    expect(await screen.findByText(/Couldn't like “Alpha”/)).toBeTruthy();
    await waitFor(() => expect(top()).toBe("Alpha"));
  });

  it("Details opens the pick in a side panel; keys wait while it is open; its buttons decide", async () => {
    const onLike = vi.fn().mockResolvedValue({});
    const onSkips = vi.fn();
    render(<Harness picks={[pick("a", "Alpha"), pick("b", "Bravo"), pick("c", "Charlie")]} onLike={onLike} onUnlike={vi.fn()} onSkips={onSkips} />);
    await userEvent.click(screen.getByRole("link", { name: /Details/ }));
    const panel = await screen.findByRole("dialog");
    expect(panel.textContent).toContain("Alpha");
    await userEvent.keyboard("{ArrowRight}");
    expect(onLike).not.toHaveBeenCalled();
    const { within } = await import("@testing-library/react");
    await userEvent.click(within(panel).getByRole("button", { name: /Like/ }));
    expect(onLike).toHaveBeenCalledWith("a");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(top()).toBe("Bravo"));
  });

  it("side arrows skip and like", async () => {
    const onLike = vi.fn().mockResolvedValue({});
    const onSkips = vi.fn();
    render(<Harness picks={[pick("a", "Alpha"), pick("b", "Bravo")]} onLike={onLike} onUnlike={vi.fn()} onSkips={onSkips} />);
    await userEvent.click(screen.getByRole("button", { name: "Skip (swipe left)" }));
    expect(onSkips).toHaveBeenLastCalledWith(["a"]);
    await waitFor(() => expect(top()).toBe("Bravo"));
    await userEvent.click(screen.getByRole("button", { name: "Like (swipe right)" }));
    expect(onLike).toHaveBeenCalledWith("b");
  });

  it("stacks the next two picks under the top card", () => {
    render(<Harness picks={[pick("a", "Alpha"), pick("b", "Bravo"), pick("c", "Charlie")]} onLike={vi.fn()} onUnlike={vi.fn()} />);
    const titles = Array.from(document.querySelectorAll("h2")).map((h) => h.textContent);
    expect(titles).toEqual(expect.arrayContaining(["Alpha", "Bravo", "Charlie"]));
  });

  it("shows the empty state when nothing is left", () => {
    render(<Harness picks={[]} onLike={vi.fn()} onUnlike={vi.fn()} />);
    expect(screen.getByText("All done")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Like" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
