import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ShareDraft } from "@shared/share";
import { QuickCapture } from "./quick-capture";

// Resizing needs a real canvas; here the image passes through unchanged.
vi.mock("@/lib/images", () => ({ prepareImage: async (b: Blob) => b }));

const draft: ShareDraft = { kind: "movie", title: "Past Lives", creator: null, note: null, link_url: null, image_url: null, cover_source: null, categories: [], images: [], sources: ["ai"] };

function setup(kind?: "movie") {
  const props = {
    kind,
    onClearKind: vi.fn(),
    onDraft: vi.fn(),
    onManual: vi.fn(),
    readDraft: vi.fn(async () => draft),
    uploadImage: vi.fn(async () => ({ id: "11111111-1111-4111-8111-111111111111" })),
  };
  render(<QuickCapture {...props} />);
  return props;
}

afterEach(() => vi.unstubAllGlobals());

describe("QuickCapture", () => {
  it("reads a pasted message with the kind the member started from", async () => {
    const p = setup("movie");
    await userEvent.type(screen.getByRole("textbox"), "watch Past Lives");
    await userEvent.click(screen.getByRole("button", { name: "Fill it in" }));
    await waitFor(() => expect(p.onDraft).toHaveBeenCalledWith(draft));
    expect(p.readDraft).toHaveBeenCalledWith({ text: "watch Past Lives", kind: "movie" });
  });

  it("uploads a pasted image and reads that, with any text typed alongside", async () => {
    const p = setup();
    await userEvent.type(screen.getByRole("textbox"), "my granola");
    const file = new File([new Uint8Array([1, 2, 3])], "shot.png", { type: "image/png" });
    fireEvent.paste(screen.getByRole("textbox"), { clipboardData: { items: [{ type: "image/png", getAsFile: () => file }] } });
    await waitFor(() => expect(p.onDraft).toHaveBeenCalled());
    expect(p.uploadImage).toHaveBeenCalledWith(file);
    expect(p.readDraft).toHaveBeenCalledWith({ image: "11111111-1111-4111-8111-111111111111", text: "my granola" });
  });

  it("reads the clipboard: an image first, otherwise its text", async () => {
    const png = new Blob([new Uint8Array([1])], { type: "image/png" });
    vi.stubGlobal("navigator", { ...navigator, clipboard: { read: async () => [{ types: ["image/png"], getType: async () => png }], readText: async () => "ignored" } });
    const p = setup();
    await userEvent.click(screen.getByRole("button", { name: /Paste from clipboard/ }));
    await waitFor(() => expect(p.uploadImage).toHaveBeenCalledWith(png));

    vi.stubGlobal("navigator", { ...navigator, clipboard: { read: async () => [], readText: async () => "https://letterboxd.com/film/past-lives/" } });
    const q = setup("movie");
    await userEvent.click(screen.getAllByRole("button", { name: /Paste from clipboard/ })[1]);
    await waitFor(() => expect(q.readDraft).toHaveBeenCalledWith({ text: "https://letterboxd.com/film/past-lives/", kind: "movie" }));
  });

  it("explains what to do when the browser blocks the clipboard, and shows a failed read", async () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: { read: async () => Promise.reject(new Error("denied")) } });
    const p = setup();
    await userEvent.click(screen.getByRole("button", { name: /Paste from clipboard/ }));
    expect(await screen.findByText(/paste into the box instead/)).toBeInTheDocument();

    p.readDraft.mockRejectedValueOnce(new Error("Too many requests — slow down a little"));
    await userEvent.type(screen.getByRole("textbox"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Fill it in" }));
    expect(await screen.findByText("Too many requests — slow down a little")).toBeInTheDocument();
    expect(p.onDraft).not.toHaveBeenCalled();
  });

  it("leads to the manual form, and can drop the assumed kind", async () => {
    const p = setup("movie");
    await userEvent.click(screen.getByRole("button", { name: "Don't assume a kind" }));
    expect(p.onClearKind).toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: /Fill in the details myself/ }));
    expect(p.onManual).toHaveBeenCalled();
  });
});
