import { describe, expect, it } from "vitest";
import { addSkip, loadSkips, MAX_SKIPS, removeSkip, saveSkips, skipsKey, swipeDecision } from "./discover";

describe("swipeDecision", () => {
  it("a short drag is no decision; far enough right likes, left skips", () => {
    expect(swipeDecision(40, 0)).toBeNull();
    expect(swipeDecision(-109, 0)).toBeNull();
    expect(swipeDecision(110, 0)).toBe("like");
    expect(swipeDecision(-110, 0)).toBe("skip");
  });

  it("a fast flick decides even when short, and beats where the card sits", () => {
    expect(swipeDecision(20, 900)).toBe("like");
    expect(swipeDecision(-20, -900)).toBe("skip");
    expect(swipeDecision(150, -900)).toBe("skip");
    expect(swipeDecision(-150, 900)).toBe("like");
  });
});

describe("skips kept on the device", () => {
  it("adds without repeats, the newest last, and drops the oldest past the cap", () => {
    expect(addSkip(["a", "b"], "a")).toEqual(["b", "a"]);
    expect(addSkip(["a", "b", "c"], "d", 3)).toEqual(["b", "c", "d"]);
    expect(removeSkip(["a", "b"], "a")).toEqual(["b"]);
  });

  it("are stored per member, and anything unreadable counts as none", () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    saveSkips(store, "m1", ["p1", "p2"]);
    expect(loadSkips(store, "m1")).toEqual(["p1", "p2"]);
    expect(loadSkips(store, "m2")).toEqual([]);
    saveSkips(store, "m1", []);
    expect(mem.has(skipsKey("m1"))).toBe(false);
    mem.set(skipsKey("m3"), "{not json");
    expect(loadSkips(store, "m3")).toEqual([]);
    mem.set(skipsKey("m4"), JSON.stringify(["ok", 3, null]));
    expect(loadSkips(store, "m4")).toEqual(["ok"]);
    mem.set(skipsKey("m5"), JSON.stringify(Array.from({ length: MAX_SKIPS + 5 }, (_, i) => `p${i}`)));
    expect(loadSkips(store, "m5")).toHaveLength(MAX_SKIPS);
    expect(loadSkips(undefined, "m1")).toEqual([]);
  });
});
