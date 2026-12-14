import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Route, Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import ProfilePage from "./profile";

vi.mock("@clerk/react", () => ({
  useAuth: () => ({ isSignedIn: true, getToken: async () => "t" }),
}));

const member = (username: string) => ({ id: `m-${username}`, username, display_name: null, avatar_url: null });

function renderProfile(username: string, me: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const body = String(url) === "/api/me"
        ? { member: { ...member(me), is_admin: false, role: "member" } }
        : { member: member(username), picks: [], page: 1, hasMore: false, total: 0, ones: [] };
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    }),
  );
  const loc = memoryLocation({ path: `/u/${username}` });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Router hook={loc.hook}>
        <Route path="/u/:username" component={ProfilePage} />
      </Router>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("ProfilePage edit button", () => {
  it("shows Edit profile on your own profile, opening the settings", async () => {
    renderProfile("ada", "ada");
    expect(await screen.findByRole("link", { name: "Edit profile" })).toHaveAttribute("href", "/settings");
  });

  it("doesn't on someone else's", async () => {
    renderProfile("bob", "ada");
    await screen.findByRole("heading", { level: 1 });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("link", { name: "Edit profile" })).toBeNull();
  });
});
