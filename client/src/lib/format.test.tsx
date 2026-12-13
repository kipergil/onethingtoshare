import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MemberAvatar } from "@/components/member-avatar";
import { nameOf } from "./format";

describe("naming members", () => {
  it("shows the @username, never the full name", () => {
    expect(nameOf({ username: "freda", display_name: "Freda Kahlo" } as never)).toBe("@freda");
  });
  it("takes avatar initials from the username", () => {
    const { container } = render(<MemberAvatar member={{ username: "uk-oburlar", display_name: "UK'de Yaşayan Oburlar", avatar_url: null }} />);
    expect(container.textContent).toBe("UO");
  });
});
