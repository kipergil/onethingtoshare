import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoadMore } from "./load-more";

let fire: (visible: boolean) => void = () => {};
beforeEach(() => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(cb: (e: Array<{ isIntersecting: boolean }>) => void) {
        fire = (visible) => cb([{ isIntersecting: visible }]);
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("LoadMore", () => {
  it("loads the next page by itself when the end of the list comes into view", () => {
    const onMore = vi.fn();
    render(<LoadMore hasMore loading={false} onMore={onMore} />);
    act(() => fire(false));
    expect(onMore).not.toHaveBeenCalled();
    act(() => fire(true));
    expect(onMore).toHaveBeenCalledTimes(1);
  });
  it("doesn't ask again while a page is still loading", () => {
    const onMore = vi.fn();
    render(<LoadMore hasMore loading onMore={onMore} />);
    act(() => fire(true));
    expect(onMore).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Loading…" })).toBeDisabled();
  });
  it("keeps a button as the fallback, and disappears at the end", async () => {
    const onMore = vi.fn();
    const { rerender } = render(<LoadMore hasMore loading={false} onMore={onMore} />);
    await userEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(onMore).toHaveBeenCalled();
    rerender(<LoadMore hasMore={false} loading={false} onMore={onMore} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
