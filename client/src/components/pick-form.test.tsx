import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LIMITS } from "@shared/limits";
import type { Pick } from "@shared/types";
import { buildPayload, PickForm, valuesFrom } from "./pick-form";

const existing: Pick = {
  id: "p1",
  kind: "book",
  title: "London Falling",
  creator: "Patrick Radden Keefe",
  note: "A mysterious death in London",
  season: 2026,
  link_url: null,
  image_url: null,
  place: null,
  status: "draft",
  date_created: "2026-12-01T00:00:00Z",
  date_updated: null,
  member: { id: "m1", username: "ada", display_name: "Ada", avatar_url: null },
};

describe("PickForm — progressive disclosure", () => {
  it("shows only what a first-time member needs; the rest sits in collapsed sections", async () => {
    render(<PickForm mode="create" initial={valuesFrom(undefined, { season: 2026 })} limits={LIMITS.free} onSubmit={() => {}} />);
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
    expect(screen.getByLabelText("By")).toBeInTheDocument();
    expect(screen.getByLabelText("Why share it?")).toBeInTheDocument();
    expect(screen.queryByLabelText("Link")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Season")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Where")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /where and when/i }));
    expect(screen.getByLabelText("Season")).toHaveValue(2026);
    expect(screen.getByLabelText("Where")).toBeInTheDocument();
  });
});

describe("PickForm — reads the same limits the server enforces", () => {
  it("locks drafts for a free member and offers them to Plus", async () => {
    const { unmount } = render(<PickForm mode="create" initial={valuesFrom(undefined, { season: 2026 })} limits={LIMITS.free} onSubmit={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: /visibility/i }));
    expect(screen.getByRole("radio", { name: /draft/i })).toBeDisabled();
    unmount();

    render(<PickForm mode="create" initial={valuesFrom(undefined, { season: 2026 })} limits={LIMITS.plus} onSubmit={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: /visibility/i }));
    expect(screen.getByRole("radio", { name: /draft/i })).toBeEnabled();
  });

  it("marks a kind as already shared once the season's slot is full", () => {
    render(
      <PickForm
        mode="create"
        initial={valuesFrom(undefined, { season: 2026 })}
        limits={LIMITS.free}
        usage={{ season: 2026, byKind: { movie: 1 }, createdToday: 1 }}
        onSubmit={() => {}}
      />,
    );
    const kinds = within(screen.getByRole("radiogroup", { name: "Kind" }));
    expect(kinds.getByRole("radio", { name: /movie/i })).toBeDisabled();
    expect(kinds.getByRole("radio", { name: /book/i })).toBeEnabled();
  });

  it("keeps an existing draft editable after a downgrade", async () => {
    render(<PickForm mode="edit" initial={valuesFrom(existing, { season: 2026 })} limits={LIMITS.free} onSubmit={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: /visibility/i }));
    expect(screen.getByRole("radio", { name: /draft/i })).toBeEnabled();
  });
});

describe("PickForm — what an edit sends", () => {
  it("changing only the title sends only the title", async () => {
    const onSubmit = vi.fn();
    render(<PickForm mode="edit" initial={valuesFrom(existing, { season: 2026 })} limits={LIMITS.plus} onSubmit={onSubmit} />);
    const title = screen.getByLabelText("Title");
    await userEvent.clear(title);
    await userEvent.type(title, "London Falling (UK)");
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }));
    expect(onSubmit).toHaveBeenCalledWith({ title: "London Falling (UK)" });
  });

  it("a cleared field is sent so the server can null it; untouched ones are absent", () => {
    const initial = valuesFrom(existing, { season: 2026 });
    expect(buildPayload("edit", initial, { ...initial, note: "" })).toEqual({ note: "" });
    expect(buildPayload("edit", initial, initial)).toEqual({});
  });

  it("a create sends the filled fields and the season as a number", () => {
    const initial = valuesFrom(undefined, { kind: "movie", season: 2026 });
    expect(buildPayload("create", initial, { ...initial, title: "The Odyssey", creator: "Christopher Nolan" })).toEqual({
      kind: "movie",
      title: "The Odyssey",
      creator: "Christopher Nolan",
      status: "published",
      season: 2026,
    });
  });
});
