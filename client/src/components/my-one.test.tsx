import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Pick } from "@shared/types";
import { MyOnePanel, MyOneStatement, myOneBadgeText } from "./my-one";
import { PickCard } from "./pick-card";

const base: Pick = {
  id: "p1",
  kind: "movie",
  title: "Past Lives",
  creator: "Celine Song",
  note: null,
  link_url: null,
  image_url: null,
  categories: ["drama", "romance"],
  my_one: [],
  former_my_one: [],
  status: "published",
  date_created: "2026-12-01T10:00:00Z",
  date_updated: null,
  member: { id: "m1", username: "freda", display_name: "Freda Kahlo", avatar_url: null },
};

describe("my one — what others see", () => {
  it("names the member and the slot on the card", () => {
    expect(myOneBadgeText(base)).toBeNull();
    expect(myOneBadgeText({ ...base, my_one: ["*"] })).toBe("@freda's one");
    expect(myOneBadgeText({ ...base, my_one: ["*", "drama", "romance"] })).toBe("@freda's one · Drama +1");
    render(<PickCard pick={{ ...base, my_one: ["drama"] }} />);
    expect(screen.getByText("@freda's one · Drama")).toBeInTheDocument();
  });

  it("states it on the item page, with what it used to be", () => {
    render(<MyOneStatement pick={{ ...base, my_one: ["*"], former_my_one: ["drama"] }} />);
    expect(screen.getByText(/for films overall/)).toBeInTheDocument();
    expect(screen.getByText("Previously @freda's one for Drama")).toBeInTheDocument();
  });
});

describe("MyOnePanel — the owner's control", () => {
  it("offers overall and each tag, saves the new set, and says what it replaced", async () => {
    const onChange = vi.fn(async () => ({ replaced: [{ id: "p0", title: "Aftersun", slots: ["drama"] }] }));
    render(<MyOnePanel pick={{ ...base, my_one: ["*"] }} onChange={onChange} />);
    expect(screen.getByRole("button", { name: "Overall film" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Drama" }));
    expect(onChange).toHaveBeenCalledWith(["*", "drama"]);
    expect(await screen.findByText(/“Aftersun” was your one for Drama/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Overall film" }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("asks for a draft to be published first, and hides before the migration", () => {
    const { unmount } = render(<MyOnePanel pick={{ ...base, status: "draft" }} onChange={vi.fn()} />);
    expect(screen.getByText(/Publish it first/)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    unmount();
    const { container } = render(<MyOnePanel pick={{ ...base, my_one: undefined }} onChange={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
