import { describe, expect, it, beforeEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { CONSENT_KEY } from "@/lib/analytics";
import { ConsentNotice, OPEN_CONSENT_EVENT } from "./consent-notice";

describe("ConsentNotice", () => {
  beforeEach(() => localStorage.clear());

  it("asks once, remembers the answer, and can be reopened from the footer", () => {
    const { rerender } = render(<ConsentNotice enabled />);
    fireEvent.click(screen.getByRole("button", { name: "No thanks" }));
    expect(localStorage.getItem(CONSENT_KEY)).toBe("denied");
    expect(screen.queryByRole("dialog")).toBeNull();

    rerender(<ConsentNotice enabled />);
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => void window.dispatchEvent(new Event(OPEN_CONSENT_EVENT)));
    fireEvent.click(screen.getByRole("button", { name: "Allow" }));
    expect(localStorage.getItem(CONSENT_KEY)).toBe("granted");
  });

  it("is not shown when analytics isn't set up", () => {
    render(<ConsentNotice enabled={false} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
