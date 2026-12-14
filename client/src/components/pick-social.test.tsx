import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PickSocial } from "@shared/types";
import { timeAgo } from "@/lib/format";
import { applyReaction, keys, usePickSocial } from "@/lib/queries";
import { CommentsSection, ReactionPanel } from "./pick-social";

const member = { id: "m2", username: "bob", display_name: "Bob", avatar_url: null };
const social = (over: Partial<PickSocial> = {}): PickSocial => ({
  available: true,
  likes: 2,
  liked: false,
  dislikes: 1,
  disliked: false,
  dislikes_available: true,
  can_interact: true,
  comments: [
    { id: "c1", body: "Mine", date_created: "2026-12-01T10:00:00Z", member, can_delete: true },
    { id: "c2", body: "Theirs", date_created: "2026-12-01T11:00:00Z", member: { ...member, id: "m3", username: "eve", display_name: "Eve" }, can_delete: false },
  ],
  ...over,
});

function withClient(ui: ReactNode, qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })) {
  return { qc, ...render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>) };
}

afterEach(() => vi.unstubAllGlobals());

describe("timeAgo", () => {
  const now = Date.parse("2026-12-10T12:00:00Z");
  it("is short for recent things and a date for old ones", () => {
    expect(timeAgo("2026-12-10T11:59:30Z", now)).toBe("just now");
    expect(timeAgo("2026-12-10T11:55:00Z", now)).toBe("5m");
    expect(timeAgo("2026-12-10T09:00:00Z", now)).toBe("3h");
    expect(timeAgo("2026-12-08T12:00:00Z", now)).toBe("2d");
    expect(timeAgo("2026-11-01T12:00:00Z", now)).toBe("1 Nov 2026");
    expect(timeAgo("nonsense", now)).toBe("");
  });
});

describe("CommentsSection", () => {
  it("offers delete only on comments the viewer may delete", () => {
    withClient(<CommentsSection pickId="p1" viewer="user_bob" social={social()} signedIn failed={false} />);
    expect(screen.getAllByRole("button", { name: "Delete comment" })).toHaveLength(1);
    expect(screen.getByRole("textbox", { name: "Add a comment" })).toBeInTheDocument();
  });

  it("asks a signed-out visitor to sign in, and brings them back to the comments", () => {
    withClient(<CommentsSection pickId="p1" viewer={null} social={social({ can_interact: false })} signedIn={false} failed={false} />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", `/sign-in?redirect=${encodeURIComponent("/p/p1#comments")}`);
  });

  it("disappears while likes and comments aren't set up yet", () => {
    const { container } = withClient(<CommentsSection pickId="p1" viewer={null} social={social({ available: false })} signedIn={false} failed={false} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("applyReaction", () => {
  const base = { likes: 2, liked: false, dislikes: 1, disliked: false };
  it("a like takes back the viewer's dislike, and the other way round", () => {
    expect(applyReaction({ ...base, dislikes: 1, disliked: true }, "like", true)).toEqual({ likes: 3, liked: true, dislikes: 0, disliked: false });
    expect(applyReaction({ ...base, likes: 2, liked: true }, "dislike", true)).toEqual({ likes: 1, liked: false, dislikes: 2, disliked: true });
  });
  it("turning one off leaves the other alone, and repeating changes nothing", () => {
    expect(applyReaction({ ...base, liked: true }, "like", false)).toEqual({ likes: 1, liked: false, dislikes: 1, disliked: false });
    expect(applyReaction({ ...base, liked: true }, "like", true)).toEqual({ ...base, liked: true });
    expect(applyReaction({ ...base, likes: 0 }, "like", false)).toEqual({ ...base, likes: 0 });
  });
});

describe("ReactionPanel", () => {
  function Harness() {
    const s = usePickSocial("p1", "user_bob");
    return <ReactionPanel pickId="p1" viewer="user_bob" social={s.data} signedIn />;
  }
  const seeded = (data: PickSocial) => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
    qc.setQueryData([...keys.social("p1"), "user_bob"], data);
    return qc;
  };

  it("shows both totals and the split", () => {
    withClient(<Harness />, seeded(social({ likes: 3, dislikes: 1 })));
    expect(screen.getByRole("button", { name: "Like (3 likes)" })).toHaveTextContent("3");
    expect(screen.getByRole("button", { name: "Dislike (1 dislike)" })).toHaveTextContent("1");
    expect(screen.getByText("4 votes · 75% liked it")).toBeInTheDocument();
  });

  it("switches a dislike to a like at once, and puts it back when the server refuses", async () => {
    let release: (r: Response) => void = () => undefined;
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => (release = resolve)));
    vi.stubGlobal("fetch", fetchMock);
    withClient(<Harness />, seeded(social({ likes: 2, dislikes: 1, disliked: true })));

    fireEvent.click(screen.getByRole("button", { name: /^Like/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Take back your like/ })).toHaveTextContent("3"));
    expect(screen.getByRole("button", { name: /^Dislike/ })).toHaveTextContent("0");
    expect(fetchMock).toHaveBeenCalledWith("/api/picks/p1/like", expect.objectContaining({ method: "PUT" }));

    await act(async () => release(new Response(JSON.stringify({ error: "nope", code: "unavailable" }), { status: 503 })));
    await waitFor(() => expect(screen.getByRole("button", { name: /Take back your dislike/ })).toHaveTextContent("1"));
    expect(screen.getByRole("button", { name: /^Like/ })).toHaveTextContent("2");
  });

  it("sends signed-out visitors to sign in, and hides dislike until it's set up", () => {
    withClient(<ReactionPanel pickId="p1" viewer={null} social={social({ dislikes_available: false, can_interact: false })} signedIn={false} />);
    expect(screen.getByRole("link", { name: /sign in to vote/ })).toHaveAttribute("href", `/sign-in?redirect=${encodeURIComponent("/p/p1")}`);
    expect(screen.queryByRole("link", { name: /^Dislike/ })).toBeNull();
  });
});
