import { beforeEach, describe, expect, it } from "vitest";
import { arrive, cameFrom, installNavMemory, pageName, resetNavMemory } from "./nav-memory";

installNavMemory(window);

const scrollTo = (y: number) => {
  Object.defineProperty(window, "scrollY", { value: y, configurable: true });
  window.dispatchEvent(new Event("scroll"));
};
const back = () => window.dispatchEvent(new PopStateEvent("popstate"));

beforeEach(() => resetNavMemory());

describe("nav memory", () => {
  it("going back returns to where the page was left; a new page starts at the top", () => {
    expect(arrive("/")).toBe(0);
    scrollTo(3200);
    window.history.pushState(null, "", "/p/1");
    expect(arrive("/p/1")).toBe(0);
    expect(cameFrom()).toBe("/");
    scrollTo(500);
    back();
    expect(arrive("/")).toBe(3200);
  });

  it("stays put when only the filters change, and keeps where the page was opened from", () => {
    arrive("/u/ada");
    window.history.pushState(null, "", "/search");
    arrive("/search");
    window.history.replaceState(null, "", "/search?q=cheese");
    expect(arrive("/search?q=cheese")).toBeNull();
    expect(cameFrom()).toBe("/u/ada");
    window.history.pushState(null, "", "/search?q=cheese&img=1");
    expect(arrive("/search?q=cheese&img=1")).toBeNull();
  });

  it("knows a page opened straight from a link came from nowhere", () => {
    arrive("/p/1");
    expect(cameFrom()).toBeNull();
  });

  it("names the page a Back button returns to", () => {
    expect(pageName(null)).toBe("Feed");
    expect(pageName("/kind/place?category=bar")).toBe("Feed");
    expect(pageName("/kind/book?q=dune")).toBe("Results");
    expect(pageName("/u/ada")).toBe("Profile");
    expect(pageName("/favorites")).toBe("Favorites");
    expect(pageName("/p/abc")).toBe("Item");
    expect(pageName("/settings")).toBe("Profile settings");
    expect(pageName("/share-help")).toBe("Back");
  });
});
