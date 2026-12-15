import { describe, expect, it } from "vitest";
import { safeRedirect, signInHref } from "./sign-in";

describe("safeRedirect", () => {
  it("keeps a same-site path with its query", () => {
    expect(safeRedirect("/collections/bakeries?q=simit&sort=name")).toBe("/collections/bakeries?q=simit&sort=name");
  });
  it("refuses other origins and protocol-relative paths", () => {
    for (const bad of ["https://evil.example", "//evil.example/x", "/\\evil.example", "javascript:alert(1)", ""]) {
      expect(safeRedirect(bad)).toBe("/");
    }
    expect(safeRedirect(null)).toBe("/");
  });
  it("never sends you back to the sign-in or sign-up page", () => {
    expect(safeRedirect("/sign-in?redirect=%2Fp%2F1")).toBe("/");
    expect(safeRedirect("/sign-up")).toBe("/");
    expect(safeRedirect("/sign-inspector")).toBe("/sign-inspector");
  });
});

describe("signInHref", () => {
  it("carries the page you were on, query included", () => {
    expect(signInHref("/p/abc?x=1")).toBe("/sign-in?redirect=%2Fp%2Fabc%3Fx%3D1");
    expect(signInHref("/discover", "sign-up")).toBe("/sign-up?redirect=%2Fdiscover");
  });
  it("adds nothing for the home page or an unsafe target", () => {
    expect(signInHref("/")).toBe("/sign-in");
    expect(signInHref("//evil.example")).toBe("/sign-in");
    expect(signInHref("/sign-in?redirect=%2Fx")).toBe("/sign-in");
  });
});
