import { describe, expect, it } from "vitest";
import { canEditPick, canViewPick } from "./permissions.js";

const owner = { id: "m1", is_admin: false };
const stranger = { id: "m2", is_admin: false };
const admin = { id: "m3", is_admin: true };
const published = { member: { id: "m1", username: "a", display_name: null, avatar_url: null }, status: "published" as const };
const draft = { ...published, status: "draft" as const };

describe("pick permissions", () => {
  it("only the owner or an admin can edit", () => {
    expect(canEditPick(owner, published)).toBe(true);
    expect(canEditPick(admin, published)).toBe(true);
    expect(canEditPick(stranger, published)).toBe(false);
    expect(canEditPick(null, published)).toBe(false);
  });

  it("drafts are visible only to their owner and admins", () => {
    expect(canViewPick(null, published)).toBe(true);
    expect(canViewPick(stranger, draft)).toBe(false);
    expect(canViewPick(null, draft)).toBe(false);
    expect(canViewPick(owner, draft)).toBe(true);
    expect(canViewPick(admin, draft)).toBe(true);
  });

  it("a truthy-but-not-true is_admin does not grant edit", () => {
    expect(canEditPick({ id: "m9", is_admin: "true" as unknown as boolean }, published)).toBe(false);
  });
});
