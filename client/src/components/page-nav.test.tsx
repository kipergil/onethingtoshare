import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { arrive, resetNavMemory } from "@/lib/nav-memory";
import { PageNav } from "./page-nav";

beforeEach(() => resetNavMemory());

function renderAt(path: string, ui: React.ReactNode) {
  const loc = memoryLocation({ path, record: true });
  render(<Router hook={loc.hook}>{ui}</Router>);
  return loc;
}

describe("PageNav", () => {
  it("goes back in history, named after the page it came from, with a Home link", async () => {
    arrive("/u/ada");
    window.history.pushState(null, "", "/p/1");
    arrive("/p/1");
    const back = vi.spyOn(window.history, "back").mockImplementation(() => undefined);
    const loc = renderAt("/p/1", <PageNav />);
    await userEvent.click(screen.getByRole("button", { name: /Profile/ }));
    expect(back).toHaveBeenCalledOnce();
    expect(loc.history).toEqual(["/p/1"]);
    expect(screen.getByRole("link", { name: /Home/ })).toHaveAttribute("href", "/");
    back.mockRestore();
  });

  it("opened straight from a link, goes to the fallback instead of leaving the site", async () => {
    arrive("/picks/9/edit");
    const back = vi.spyOn(window.history, "back").mockImplementation(() => undefined);
    const loc = renderAt("/picks/9/edit", <PageNav fallback="/p/9" fallbackLabel="Item" />);
    await userEvent.click(screen.getByRole("button", { name: /Item/ }));
    expect(back).not.toHaveBeenCalled();
    expect(loc.history.at(-1)).toBe("/p/9");
    back.mockRestore();
  });

  it("leaves out Home when Back already leads to the feed", () => {
    arrive("/?kind=book");
    window.history.pushState(null, "", "/p/1");
    arrive("/p/1");
    renderAt("/p/1", <PageNav />);
    expect(screen.getByRole("button", { name: /Feed/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Home/ })).toBeNull();
  });
});
