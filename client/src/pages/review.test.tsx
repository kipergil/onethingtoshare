import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChangeRequest, ChangeRequestList, Me, Pick } from "@shared/types";
import { viewerCan } from "@/lib/permissions";
import { buildPayload, valuesFrom } from "@/components/pick-form";
import ReviewPage from "./review";

const me = (role: Me["role"], id = "m9"): Me => ({ id, username: "staff", display_name: null, avatar_url: null, bio: null, role } as Me);

const pick: Pick = {
  id: "p1", kind: "book", title: "London Falling", creator: null, note: null, link_url: null, image_url: null,
  images: ["11111111-1111-4111-8111-111111111111"],
  status: "published", date_created: "2026-12-01T10:00:00Z", date_updated: null,
  member: { id: "m1", username: "freda", display_name: "Freda", avatar_url: null },
};

const request: ChangeRequest = {
  id: "c1",
  type: "edit",
  pick_title: "London Falling",
  pick: { id: "p1", title: "London Falling", kind: "book" },
  member: { id: "m2", username: "ada" },
  owner: { id: "m1", username: "freda" },
  changes: [{ field: "creator", before: null, after: "Patrick Radden Keefe", now: null }],
  message: "Added the author",
  status: "pending",
  reviewer: null,
  review_note: null,
  date_reviewed: null,
  date_created: "2026-12-10T10:00:00Z",
  can_review: true,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("viewerCan", () => {
  it("lets the owner and staff edit, and everyone else only suggest", () => {
    expect(viewerCan(me("member", "m1"), pick)).toMatchObject({ edit: true, remove: true, suggest: false });
    expect(viewerCan(me("editor"), pick)).toMatchObject({ edit: true, remove: false, suggest: false, review: true });
    expect(viewerCan(me("admin"), pick)).toMatchObject({ edit: true, remove: true });
    expect(viewerCan(me("member"), pick)).toMatchObject({ edit: false, remove: false, suggest: true, review: false });
  });
  it("offers no suggestions on a draft", () => {
    expect(viewerCan(me("member"), { ...pick, status: "draft" }).suggest).toBe(false);
  });
});

describe("a suggestion's payload", () => {
  it("never carries photos or visibility, only what changed", () => {
    const initial = valuesFrom(pick);
    const out = buildPayload("suggest", initial, { ...initial, creator: "Patrick Radden Keefe", images: [], status: "draft" });
    expect(out).toEqual({ creator: "Patrick Radden Keefe" });
  });
});

function renderPage(list: ChangeRequestList, viewer: Me) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const body = url === "/api/me" ? { member: viewer } : url.startsWith("/api/changes?") ? list : url.startsWith("/api/admin/members") ? { members: [] } : { ...request, status: "approved" };
    void init;
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ReviewPage />
    </QueryClientProvider>,
  );
  return fetchMock;
}

describe("ReviewPage", () => {
  it("shows what would change and sends the decision", async () => {
    const fetchMock = renderPage({ available: true, requests: [request], page: 1, hasMore: false, total: 1 }, me("editor"));
    const card = await screen.findByRole("article", { name: "London Falling" });
    expect(within(card).getByText("Patrick Radden Keefe")).toBeInTheDocument();
    expect(within(card).getByText("Added the author")).toBeInTheDocument();
    expect(screen.getByText("1 suggestion")).toBeInTheDocument();
    await userEvent.click(within(card).getByRole("button", { name: /approve/i }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/api/changes/c1/review", expect.objectContaining({ method: "POST", body: JSON.stringify({ decision: "approve" }) })),
    );
  });

  it("hides the buttons from someone who may not decide", async () => {
    renderPage({ available: true, requests: [{ ...request, can_review: false }], page: 1, hasMore: false, total: 1 }, me("member"));
    const card = await screen.findByRole("article", { name: "London Falling" });
    expect(within(card).queryByRole("button", { name: /approve/i })).toBeNull();
    expect(within(card).getByText(/Waiting for the owner/)).toBeInTheDocument();
  });

  it("gives admins, and only admins, the roles panel", async () => {
    renderPage({ available: true, requests: [], page: 1, hasMore: false, total: 0 }, me("admin"));
    expect(await screen.findByRole("heading", { name: "People and roles" })).toBeInTheDocument();
    cleanup();
    renderPage({ available: true, requests: [], page: 1, hasMore: false, total: 0 }, me("editor"));
    expect(await screen.findByText("Nothing waiting")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "People and roles" })).toBeNull();
  });
});

describe("removal requests", () => {
  const removal: ChangeRequest = { ...request, id: "r1", type: "removal", changes: [], message: "It closed last year" };

  it("only members who can't delete it may ask", () => {
    expect(viewerCan(me("member"), pick).requestRemoval).toBe(true);
    expect(viewerCan(me("editor"), pick).requestRemoval).toBe(true);
    expect(viewerCan(me("member", "m1"), pick).requestRemoval).toBe(false);
    expect(viewerCan(me("admin"), pick).requestRemoval).toBe(false);
    expect(viewerCan(me("member"), { ...pick, status: "draft" }).requestRemoval).toBe(false);
  });

  it("shows the reason, and asks before removing", async () => {
    const fetchMock = renderPage({ available: true, requests: [removal], page: 1, hasMore: false, total: 1 }, me("editor"));
    const card = await screen.findByRole("article", { name: "London Falling" });
    expect(within(card).getByText("Removal request")).toBeInTheDocument();
    expect(within(card).getByText("It closed last year")).toBeInTheDocument();
    expect(within(card).queryByText("becomes")).toBeNull();
    await userEvent.click(within(card).getByRole("button", { name: /Approve removal/ }));
    expect(fetchMock).not.toHaveBeenCalledWith("/api/changes/r1/review", expect.anything());
    await userEvent.click(await screen.findByRole("button", { name: "Remove it" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/api/changes/r1/review", expect.objectContaining({ body: JSON.stringify({ decision: "approve" }) })),
    );
  });

  it("keeps the title of an item that was removed", async () => {
    renderPage({ available: true, requests: [{ ...removal, status: "approved", can_review: false, pick: null }], page: 1, hasMore: false, total: 1 }, me("member"));
    expect(await screen.findByText("London Falling")).toHaveClass("line-through");
  });
});
