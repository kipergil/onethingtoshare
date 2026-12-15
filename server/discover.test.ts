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
  const ada = seedMember(ctx.fake, { external_user_id: "user_ada", username: "ada" });
  const bob = seedMember(ctx.fake, { external_user_id: "user_bob", username: "bob" });
  const cy = seedMember(ctx.fake, { external_user_id: "user_cy", username: "cy" });
  let n = 0;
  const add = (member: { id: string }, kind: string, title: string, extra: Record<string, unknown> = {}) => {
    const id = `p${++n}`;
    ctx.fake.schema.otts_picks.rows.push({
      id, member: member.id, kind, title, creator: null, note: null, link_url: null, image_url: null, images: null,
      categories: null, my_one: null, former_my_one: null,
      status: "published", date_created: `2026-12-${String(10 + n).padStart(2, "0")}T00:00:00Z`, date_updated: null, ...extra,
    });
    return id;
  };
  const like = (pick: string, member: { id: string }) =>
    ctx.fake.schema.otts_likes.rows.push({ id: `${pick}-${member.id}`, pick, member: member.id, key: `${pick}:${member.id}`, date_created: "2026-12-30T00:00:00Z" });
  const discover = (query = "", user = "user_ada") => request(ctx.app).get(`/api/discover${query}`).set("x-test-user", user);
  return { ...ctx, ada, bob, cy, add, like, discover };
}

const titles = (body: { picks: Array<{ title: string }> }) => body.picks.map((p) => p.title);

describe("GET /api/discover", () => {
  it("shows other members' published picks the viewer hasn't liked, newest first", async () => {
    const { ada, bob, cy, add, like, discover } = await boot();
    add(ada, "movie", "Ada's own");
    add(bob, "movie", "Bob older");
    const liked = add(cy, "book", "Already liked");
    add(bob, "movie", "Bob draft", { status: "draft" });
    add(cy, "place", "Cy newest");
    like(liked, ada);
    const res = await discover();
    expect(res.status).toBe(200);
    expect(res.body.available).toBe(true);
    expect(titles(res.body)).toEqual(["Cy newest", "Bob older"]);
  });

  it("a like by someone else doesn't hide the pick from the viewer", async () => {
    const { bob, cy, add, like, discover } = await boot();
    const p = add(bob, "movie", "Liked by Cy");
    like(p, cy);
    expect(titles((await discover()).body)).toEqual(["Liked by Cy"]);
  });

  it("narrows to one kind, and refuses an unknown kind", async () => {
    const { bob, add, discover } = await boot();
    add(bob, "movie", "A film");
    add(bob, "book", "A book");
    expect(titles((await discover("?kind=book")).body)).toEqual(["A book"]);
    expect((await discover("?kind=spaceship")).status).toBe(400);
  });

  it("leaves out picks of retired kinds", async () => {
    const { bob, add, discover } = await boot();
    add(bob, "activity", "Old activity");
    add(bob, "movie", "A film");
    expect(titles((await discover()).body)).toEqual(["A film"]);
  });

  it("shows a signed-out visitor a first look only: published picks, how many in all, nothing to like", async () => {
    const { bob, add, app } = await boot();
    for (let i = 0; i < 30; i++) add(bob, "movie", `Film ${i}`);
    add(bob, "movie", "A draft", { status: "draft" });
    const res = await request(app).get("/api/discover");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ available: true, preview: true, total: 30 });
    expect(res.body.picks).toHaveLength(25);
    expect(titles(res.body)).not.toContain("A draft");
    expect(res.headers["cache-control"]).toContain("no-store");
    expect((await request(app).put(`/api/picks/${"p1"}/like`)).status).toBe(401);
  });

  it("says it's unavailable, rather than failing, before likes exist", async () => {
    const { app, fake } = await setup(oldSchema());
    cleanup.push(fake.close);
    seedMember(fake, { external_user_id: "user_ada", username: "ada" });
    const res = await request(app).get("/api/discover").set("x-test-user", "user_ada");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ available: false, picks: [] });
  });
});
