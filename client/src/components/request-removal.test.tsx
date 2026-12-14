import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RequestRemoval } from "./request-removal";

function renderIt(signedIn: boolean, status = 201, body: object = { id: "r1", type: "removal", status: "pending" }) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <RequestRemoval pickId="p1" signedIn={signedIn} />
    </QueryClientProvider>,
  );
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("RequestRemoval", () => {
  it("sends the reason for review", async () => {
    const fetchMock = renderIt(true);
    await userEvent.click(screen.getByRole("button", { name: /Request removal/ }));
    const send = screen.getByRole("button", { name: /Send for review/ });
    expect(send).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox", { name: "Why should it be removed?" }), "Closed for good");
    await userEvent.click(send);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/api/picks/p1/removal", expect.objectContaining({ method: "POST", body: JSON.stringify({ message: "Closed for good" }) })),
    );
    expect(await screen.findByText("Sent for review")).toBeInTheDocument();
  });

  it("shows why the server refused", async () => {
    renderIt(true, 409, { error: "You've already asked for this to be removed — it's waiting for review", code: "conflict" });
    await userEvent.click(screen.getByRole("button", { name: /Request removal/ }));
    await userEvent.type(screen.getByRole("textbox"), "Spam again");
    await userEvent.click(screen.getByRole("button", { name: /Send for review/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already asked");
  });

  it("sends signed-out visitors to sign in first", () => {
    renderIt(false);
    expect(screen.getByRole("link", { name: /Request removal/ })).toHaveAttribute("href", `/sign-in?redirect=${encodeURIComponent("/p/p1")}`);
  });
});
