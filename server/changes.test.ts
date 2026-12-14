import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { currentSchema, oldSchema } from "./test/fake-directus.js";
import { seedMember, setup } from "./test/helpers.js";

let cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanup.map((c) => c()));
  cleanup = [];
});

async function boot(schema = currentSchema()) {
  const ctx = await setup(schema);
  cleanup.push(ctx.fake.close);
  const owner = seedMember(ctx.fake, { external_user_id: "user_olga", username: "olga" });
  const sam = seedMember(ctx.fake, { external_user_id: "user_sam", username: "sam" });
  const eddie = seedMember(ctx.fake, { external_user_id: "user_eddie", username: "eddie", ...(schema.otts_members.fields.includes("role") ? { role: "editor" } : {}) });
  const ada = seedMember(ctx.fake, { external_user_id: "user_ada", username: "ada", is_admin: true });
  ctx.fake.schema.otts_picks.rows.push({
    id: "p1", member: owner.id, kind: "movie", title: "Past Live", creator: "Celine Sung", note: "Quiet and wonderful", link_url: null, image_url: null,
    ...(schema.otts_picks.fields.includes("images") ? { images: null, categories: "drama", my_one: null, former_my_one: null, completeness: 0 } : {}),
    status: "published", date_created: "2026-12-01T00:00:00Z", date_updated: null,
  });
  type Body = string | object;
  const as = (user: string) => ({
    suggest: (body: Body, pick = "p1") => request(ctx.app).post(`/api/picks/${pick}/changes`).set("x-test-user", user).send(body),
    list: (query = "") => request(ctx.app).get(`/api/changes?${query}`).set("x-test-user", user),
    review: (id: string, body: Body) => request(ctx.app).post(`/api/changes/${id}/review`).set("x-test-user", user).send(body),
    edit: (body: Body) => request(ctx.app).patch("/api/picks/p1").set("x-test-user", user).send(body),
    remove: () => request(ctx.app).delete("/api/picks/p1").set("x-test-user", user),
    setRole: (id: string, role: string) => request(ctx.app).patch(`/api/admin/members/${id}`).set("x-test-user", user).send({ role }),
    members: (query = "") => request(ctx.app).get(`/api/admin/members?${query}`).set("x-test-user", user),
  });
  const pick = () => ctx.fake.schema.otts_picks.rows.find((r) => r.id === "p1")!;
  return { ...ctx, owner, sam, eddie, ada, as, pick };
}

describe("suggesting a change", () => {
  it("stores only what differs, with the old values, and leaves the pick alone", async () => {
    const { as, pick } = await boot();
    const res = await as("user_sam").suggest({ changes: { title: "Past Lives", creator: "Celine Song", note: "Quiet and wonderful" }, message: "Typos" });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe("pending");
    expect(res.body.changes).toEqual([
      { field: "title", before: "Past Live", after: "Past Lives", now: "Past Live" },
      { field: "creator", before: "Celine Sung", after: "Celine Song", now: "Celine Sung" },
    ]);
    expect(pick().title).toBe("Past Live");
  });

  it("refuses a suggestion that changes nothing, and tags that don't fit the kind", async () => {
    const { as } = await boot();
    expect((await as("user_sam").suggest({ changes: { title: "Past Live" } })).status).toBe(400);
    expect((await as("user_sam").suggest({ changes: { categories: ["bakery"] } })).status).toBe(400);
    // A new kind takes its own tags.
    expect((await as("user_sam").suggest({ changes: { kind: "series", categories: ["drama"] } })).status).toBe(201);
  });

  it("can't touch photos or the status", async () => {
    const { as } = await boot();
    expect((await as("user_sam").suggest({ changes: { status: "draft" } })).status).toBe(400);
    expect((await as("user_sam").suggest({ changes: { images: [] } })).status).toBe(400);
  });

  it("is for people who can't edit directly: the owner and editors are told to edit", async () => {
    const { as } = await boot();
    expect((await as("user_olga").suggest({ changes: { title: "x" } })).status).toBe(400);
    expect((await as("user_eddie").suggest({ changes: { title: "x" } })).status).toBe(400);
    expect((await request((await boot()).app).post("/api/picks/p1/changes").send({ changes: { title: "x" } })).status).toBe(401);
  });
});

describe("who edits and deletes directly", () => {
  it("the owner, editors and admins edit; anyone else is pointed at suggesting", async () => {
    const { as } = await boot();
    expect((await as("user_sam").edit({ title: "Hijacked" })).status).toBe(403);
    expect((await as("user_eddie").edit({ title: "Past Lives" })).status).toBe(200);
    expect((await as("user_olga").edit({ title: "Past Lives (2023)" })).status).toBe(200);
  });

  it("only the owner and admins delete — not editors", async () => {
    const { as, pick } = await boot();
    expect((await as("user_eddie").remove()).status).toBe(403);
    expect(pick()).toBeDefined();
    expect((await as("user_ada").remove()).status).toBe(204);
  });

  it("only the owner marks it as their one, whatever an editor may edit", async () => {
    const { app } = await boot();
    const res = await request(app).put("/api/picks/p1/my-one").set("x-test-user", "user_eddie").send({ slots: ["*"] });
    expect(res.status).toBe(403);
  });
});

describe("reviewing", () => {
  it("approving applies the change as an edit and records who approved it", async () => {
    const { as, pick, eddie } = await boot();
    const id = (await as("user_sam").suggest({ changes: { title: "Past Lives", kind: "series" } })).body.id;
    const res = await as("user_eddie").review(id, { decision: "approve", note: "Thanks" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "approved", reviewer: { id: eddie.id, username: "eddie" }, review_note: "Thanks" });
    expect(pick()).toMatchObject({ title: "Past Lives", kind: "series" });
    // The edit's own rules ran: drama is a series tag too, so it stays.
    expect(String(pick().categories)).toBe("drama");
    expect((await as("user_ada").review(id, { decision: "reject" })).status).toBe(409);
  });

  it("rejecting leaves the pick as it was", async () => {
    const { as, pick } = await boot();
    const id = (await as("user_sam").suggest({ changes: { title: "Nope" } })).body.id;
    expect((await as("user_olga").review(id, { decision: "reject" })).body.status).toBe("rejected");
    expect(pick().title).toBe("Past Live");
  });

  it("the owner, an editor or an admin may review — not the suggester, not a stranger", async () => {
    const { as, fake } = await boot();
    seedMember(fake, { external_user_id: "user_tom", username: "tom" });
    const id = (await as("user_sam").suggest({ changes: { title: "Past Lives" } })).body.id;
    expect((await as("user_sam").review(id, { decision: "approve" })).status).toBe(403);
    expect((await as("user_tom").review(id, { decision: "approve" })).status).toBe(403);
    expect((await as("user_olga").review(id, { decision: "approve" })).status).toBe(200);
  });

  it("a suggester promoted to editor still can't approve their own suggestion", async () => {
    const { as, sam } = await boot();
    const id = (await as("user_sam").suggest({ changes: { title: "Past Lives" } })).body.id;
    await as("user_ada").setRole(sam.id, "editor");
    const queue = (await as("user_sam").list()).body.requests;
    expect(queue.find((r: { id: string }) => r.id === id).can_review).toBe(false);
    expect((await as("user_sam").review(id, { decision: "approve" })).status).toBe(403);
  });

  it("an editor's queue holds everyone's; a member's holds only those on their own picks", async () => {
    const { as, fake, owner } = await boot();
    fake.schema.otts_picks.rows.push({ ...fake.schema.otts_picks.rows[0], id: "p2", member: fake.schema.otts_members.rows.find((m) => m.username === "ada")!.id, title: "Other" });
    await as("user_sam").suggest({ changes: { title: "Past Lives" } });
    await as("user_sam").suggest({ changes: { title: "Other one" } }, "p2");
    const editor = (await as("user_eddie").list()).body;
    expect(editor.total).toBe(2);
    const mine = (await as("user_olga").list()).body;
    expect(mine.requests.map((r: { owner: { id: string } }) => r.owner.id)).toEqual([owner.id]);
    expect(mine.requests[0].can_review).toBe(true);
    const sams = (await as("user_sam").list("scope=mine")).body;
    expect(sams.total).toBe(2);
    expect(sams.requests.every((r: { can_review: boolean }) => !r.can_review)).toBe(true);
    expect((await as("user_sam").list()).body.total).toBe(0);
  });
});

describe("roles", () => {
  it("only admins list members and assign roles; it takes effect at once", async () => {
    const { as, sam, pick } = await boot();
    expect((await as("user_eddie").members()).status).toBe(403);
    expect((await as("user_eddie").setRole(sam.id, "editor")).status).toBe(403);
    expect((await as("user_ada").members("q=sa")).body.members.map((m: { username: string }) => m.username)).toEqual(["sam"]);
    const staff = (await as("user_ada").members("staff=1")).body.members.map((m: { username: string; role: string }) => `${m.username}:${m.role}`);
    expect(staff.sort()).toEqual(["ada:admin", "eddie:editor"]);
    expect((await as("user_ada").setRole(sam.id, "editor")).body.role).toBe("editor");
    expect((await as("user_sam").edit({ title: "Fixed by Sam" })).status).toBe(200);
    expect(pick().title).toBe("Fixed by Sam");
  });

  it("an is_admin admin can't be demoted here, and an admin can't demote themselves", async () => {
    const { as, ada, sam } = await boot();
    expect((await as("user_ada").setRole(ada.id, "member")).status).toBe(400);
    await as("user_ada").setRole(sam.id, "admin");
    expect((await as("user_sam").setRole(sam.id, "member")).status).toBe(400);
    expect((await as("user_ada").setRole("nope", "editor")).status).toBe(404);
  });

  it("an unknown role is refused", async () => {
    const { as, sam } = await boot();
    expect((await as("user_ada").setRole(sam.id, "owner")).status).toBe(400);
  });
});

describe("before the migration", () => {
  it("lists say unavailable and suggestions answer 503", async () => {
    const { as } = await boot(oldSchema());
    expect((await as("user_eddie").list()).body).toMatchObject({ available: false, requests: [] });
    expect((await as("user_sam").suggest({ changes: { title: "Past Lives" } })).status).toBe(503);
  });
});
