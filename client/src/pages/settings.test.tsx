import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Me } from "@shared/types";
import SettingsPage from "./settings";

const me: Me = { id: "m1", username: "freda", display_name: "Freda", avatar_url: null, bio: null, is_admin: false, role: "member", feed_filters: [], email: "freda@example.com" };

function renderWith(member: Me) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    new Response(JSON.stringify(init?.method === "PATCH" ? { ...member, ...JSON.parse(String(init.body)) } : { member }), {
      status: 200,
      headers: { "content-type": "application/json" },
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SettingsPage />
    </QueryClientProvider>,
  );
  return fetchMock;
}

const patches = (f: ReturnType<typeof renderWith>) =>
  f.mock.calls.filter(([, init]) => init?.method === "PATCH").map(([, init]) => JSON.parse(String(init!.body)));

afterEach(() => vi.unstubAllGlobals());

describe("SettingsPage email", () => {
  it("shows the saved email and sends only the email when that is all that changed", async () => {
    const fetchMock = renderWith(me);
    const input = await screen.findByLabelText("Email");
    expect(input).toHaveValue("freda@example.com");
    fireEvent.change(input, { target: { value: " new@example.com " } });
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(patches(fetchMock)).toEqual([{ email: "new@example.com" }]));
  });

  it("leaves the email out of an update that doesn't touch it", async () => {
    const fetchMock = renderWith(me);
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Freda K" } });
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(patches(fetchMock)).toEqual([{ display_name: "Freda K" }]));
  });

  it("hides the field before its migration lands", async () => {
    const { email: _omit, ...old } = me;
    renderWith(old);
    await screen.findByLabelText("Name");
    expect(screen.queryByLabelText("Email")).toBeNull();
  });
});
