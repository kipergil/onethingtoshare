import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { LinkPreview, Pick } from "@shared/types";
import { applyPreview, buildPayload, PickForm, toggleCategory, valuesFrom, withKind, type PickFormValues } from "./pick-form";

const existing: Pick = {
  id: "p1",
  kind: "book",
  title: "London Falling",
  creator: "Patrick Radden Keefe",
  note: "A mysterious death in London",
  link_url: null,
  image_url: null,
  images: ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"],
  status: "draft",
  date_created: "2026-12-01T00:00:00Z",
  date_updated: null,
  member: { id: "m1", username: "ada", display_name: "Ada", avatar_url: null },
};

const preview: LinkPreview = {
  url: "https://www.example-films.com/the-odyssey",
  title: "The Odyssey (2026)",
  description: "Odysseus's long voyage home.",
  image: "https://www.example-films.com/poster.jpg",
  siteName: "Example Films",
  creator: "Christopher Nolan",
  kind: "movie",
};

describe("PickForm — the link comes first", () => {
  it("asks for the link before anything else, and keeps secondary choices collapsed", () => {
    render(<PickForm mode="create" initial={valuesFrom()} onSubmit={() => {}} />);
    const fields = screen.getAllByRole("textbox");
    expect(fields[0]).toHaveAccessibleName("Link");
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: /draft/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/season/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/where/i)).not.toBeInTheDocument();
  });

  it("fetches the page's details on its own once a link is pasted, and fills the empty fields", async () => {
    const onFetchPreview = vi.fn(async () => preview);
    render(<PickForm mode="create" initial={valuesFrom()} onSubmit={() => {}} onFetchPreview={onFetchPreview} />);
    await userEvent.type(screen.getByLabelText("Title"), "My own title");
    await userEvent.click(screen.getByLabelText("Link"));
    await userEvent.paste("example-films.com/the-odyssey");

    await waitFor(() => expect(onFetchPreview).toHaveBeenCalledWith("https://example-films.com/the-odyssey"));
    await waitFor(() => expect(screen.getByLabelText("Director")).toHaveValue("Christopher Nolan"));
    expect(screen.getByLabelText("Title")).toHaveValue("My own title"); // the member's words win
    expect(screen.getByLabelText("Why share it?")).toHaveValue("Odysseus's long voyage home.");
    expect(within(screen.getByRole("radiogroup", { name: "Kind" })).getByRole("radio", { name: /movie/i })).toHaveAttribute("aria-checked", "true");
    expect(onFetchPreview).toHaveBeenCalledTimes(1);
  });

  it("applyPreview never overwrites what the member chose", () => {
    const mine = { ...valuesFrom(), kind: "book" as const, creator: "Me" };
    expect(applyPreview(mine, preview)).toMatchObject({ kind: "book", creator: "Me", title: "The Odyssey (2026)", image_url: preview.image });
  });
});

describe("PickForm — the 'By' field is named for the kind", () => {
  it("relabels as the kind changes", async () => {
    render(<PickForm mode="create" initial={valuesFrom()} onSubmit={() => {}} />);
    expect(screen.getByLabelText("By")).toBeInTheDocument();
    const kinds = within(screen.getByRole("radiogroup", { name: "Kind" }));
    await userEvent.click(kinds.getByRole("radio", { name: /book/i }));
    expect(screen.getByLabelText("Author")).toBeInTheDocument();
    await userEvent.click(kinds.getByRole("radio", { name: /supermarket product/i }));
    expect(screen.getByLabelText("Brand")).toBeInTheDocument();
  });
});

describe("PickForm — photos", () => {
  it("offers no more uploads once three photos are attached", () => {
    const three = { ...existing, images: [...existing.images!, "33333333-3333-4333-8333-333333333333"] };
    render(<PickForm mode="edit" initial={valuesFrom(three)} onSubmit={() => {}} onUpload={async () => ({ id: "x" })} />);
    expect(screen.getAllByRole("img", { name: /photo \d/i })).toHaveLength(3);
    expect(screen.queryByLabelText("Add photos")).not.toBeInTheDocument();
  });

  it("making a photo the cover moves it first; the edit sends the new order", async () => {
    const onSubmit = vi.fn();
    render(<PickForm mode="edit" initial={valuesFrom(existing)} onSubmit={onSubmit} onUpload={async () => ({ id: "x" })} />);
    expect(screen.getByLabelText("Add photos")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Make photo 2 the cover" }));
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }));
    expect(onSubmit).toHaveBeenCalledWith({ images: [existing.images![1], existing.images![0]] });
  });
});

describe("PickForm — what an edit sends", () => {
  it("changing only the title sends only the title", async () => {
    const onSubmit = vi.fn();
    render(<PickForm mode="edit" initial={valuesFrom(existing)} onSubmit={onSubmit} />);
    const title = screen.getByLabelText("Title");
    await userEvent.clear(title);
    await userEvent.type(title, "London Falling (UK)");
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }));
    expect(onSubmit).toHaveBeenCalledWith({ title: "London Falling (UK)" });
  });

  it("a cleared field is sent so the server can null it; untouched ones are absent", () => {
    const initial = valuesFrom(existing);
    expect(buildPayload("edit", initial, { ...initial, note: "" })).toEqual({ note: "" });
    expect(buildPayload("edit", initial, { ...initial, images: [] })).toEqual({ images: [] });
    expect(buildPayload("edit", initial, initial)).toEqual({});
  });

  it("a create sends only the filled fields", () => {
    const initial = valuesFrom(undefined, { kind: "movie" });
    expect(buildPayload("create", initial, { ...initial, title: "The Odyssey", creator: "Christopher Nolan" })).toEqual({
      kind: "movie",
      title: "The Odyssey",
      creator: "Christopher Nolan",
      status: "published",
    });
  });
});

describe("categories in the form", () => {
  it("a new kind keeps only the tags that also belong to it", () => {
    const movie = { ...valuesFrom(), kind: "movie" as const, categories: ["comedy", "western"] };
    expect(withKind(movie, "series").categories).toEqual(["comedy", "western"]);
    expect(withKind(movie, "music").categories).toEqual([]);
  });

  it("toggles a tag on and off, and stops adding at the limit", () => {
    let v: PickFormValues = { ...valuesFrom(), kind: "movie" };
    for (const c of ["action", "comedy", "drama", "crime", "horror"]) v = toggleCategory(v, c);
    expect(toggleCategory(v, "war").categories).toHaveLength(5);
    expect(toggleCategory(v, "drama").categories).toEqual(["action", "comedy", "crime", "horror"]);
  });

  it("sends tags on create, and on edit only when they changed (an empty list clears them)", () => {
    const initial = valuesFrom({ kind: "movie", title: "X", categories: ["drama"] });
    expect(buildPayload("create", initial, initial)).toMatchObject({ categories: ["drama"] });
    expect(buildPayload("edit", initial, initial)).toEqual({});
    expect(buildPayload("edit", initial, { ...initial, categories: [] })).toEqual({ categories: [] });
    expect(buildPayload("create", valuesFrom({ kind: "movie", title: "X" }), valuesFrom({ kind: "movie", title: "X" }))).not.toHaveProperty("categories");
  });

  it("offers the chosen kind's categories as tags, and none before a kind is chosen", () => {
    const { rerender } = render(<PickForm mode="create" initial={valuesFrom()} onSubmit={() => undefined} />);
    expect(screen.queryByRole("button", { name: "Drama" })).not.toBeInTheDocument();
    rerender(<PickForm key="m" mode="create" initial={valuesFrom({ kind: "music" })} onSubmit={() => undefined} />);
    expect(screen.getByRole("button", { name: "Jazz" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByRole("button", { name: "Drama" })).not.toBeInTheDocument();
  });
});

describe("PickForm — a cover from the catalogues", () => {
  const POSTER = "https://upload.wikimedia.org/p.png";

  it("once a kind and title are typed, finds a cover by itself and says where it came from", async () => {
    const onFindCover = vi.fn(async () => ({ image_url: POSTER, source: "wikipedia" as const }));
    const onSubmit = vi.fn();
    render(<PickForm mode="create" initial={valuesFrom(undefined, { kind: "movie" })} onSubmit={onSubmit} onFindCover={onFindCover} />);
    await userEvent.type(screen.getByLabelText("Title"), "Past Lives");
    await screen.findByText(/Cover found on Wikipedia/, undefined, { timeout: 3000 });
    expect(onFindCover).toHaveBeenCalledTimes(1);
    expect(onFindCover).toHaveBeenCalledWith({ kind: "movie", title: "Past Lives", creator: null });
    await userEvent.click(screen.getByRole("button", { name: /share it/i }));
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ title: "Past Lives", image_url: POSTER });
  });

  it("never looks one up when the pick already has a picture, and says so when the button finds nothing", async () => {
    const onFindCover = vi.fn(async () => null);
    const { unmount } = render(
      <PickForm mode="create" initial={{ ...valuesFrom(undefined, { kind: "movie" }), image_url: "https://img.example.com/own.jpg" }} onSubmit={() => {}} onFindCover={onFindCover} />,
    );
    await userEvent.type(screen.getByLabelText("Title"), "Past Lives");
    await new Promise((r) => setTimeout(r, 1500));
    expect(onFindCover).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Find a cover" })).not.toBeInTheDocument();
    unmount();

    render(<PickForm mode="edit" initial={valuesFrom({ ...existing, images: [], image_url: null })} onSubmit={() => {}} onFindCover={onFindCover} />);
    await userEvent.click(screen.getByRole("button", { name: "Find a cover" }));
    expect(await screen.findByText(/No cover found/)).toBeInTheDocument();
    expect(onFindCover).toHaveBeenCalledWith({ kind: "book", title: "London Falling", creator: "Patrick Radden Keefe" });
  });
});

describe("PickForm cancel", () => {
  it("leaves without saving", async () => {
    const onSubmit = vi.fn();
    const onCancel = vi.fn();
    render(<PickForm mode="edit" initial={valuesFrom(existing)} submitting={false} error={null} onSubmit={onSubmit} onCancel={onCancel} />);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
