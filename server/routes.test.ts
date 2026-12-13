import { randomUUID } from "node:crypto";
import request from "supertest";
import { Webhook } from "svix";
import { afterEach, describe, expect, it } from "vitest";
import { currentSchema, OTHER_FOLDER_ID } from "./test/fake-directus.js";
import { seedMember, setup } from "./test/helpers.js";

let cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanup.map((c) => c()));
  cleanup = [];
});

const CLERK_SECRET = "whsec_" + Buffer.from("clerk-test-secret-0123456789").toString("base64");

async function boot() {
  const ctx = await setup(currentSchema(), { env: { clerkWebhookSecret: CLERK_SECRET } });
  cleanup.push(ctx.fake.close);
  const freda = seedMember(ctx.fake, { external_user_id: "user_freda", username: "freda" });
  const paula = seedMember(ctx.fake, { external_user_id: "user_paula", username: "paula" });
  return { ...ctx, freda, paula };
}

/** The smallest real PNG header followed by padding: enough for content sniffing. */
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(document.cookie)"></svg>');

const upload = (app: Parameters<typeof request>[0], user: string, body: Buffer = PNG, type = "image/png") =>
  request(app).post("/api/uploads").set("x-test-user", user).set("content-type", type).send(body);

describe("signed-out visitor", () => {
  it("can read the feed and profiles but nothing personal", async () => {
    const { app } = await boot();
    expect((await request(app).get("/api/feed")).status).toBe(200);
    expect((await request(app).get("/api/feed?kind=supermarket_product")).status).toBe(200);
    expect((await request(app).get("/api/feed?kind=car")).status).toBe(400);
    expect((await request(app).get("/api/members/freda")).status).toBe(200);
    for (const [method, path] of [["get", "/api/me"], ["get", "/api/me/picks"], ["post", "/api/picks"], ["patch", "/api/picks/x"], ["delete", "/api/picks/x"], ["post", "/api/link-preview"], ["post", "/api/uploads"]] as const) {
      expect((await request(app)[method](path).send({})).status, `${method} ${path}`).toBe(401);
    }
  });

  it("has no pricing or billing routes", async () => {
    const { app } = await boot();
    for (const path of ["/api/config", "/api/billing/checkout", "/api/webhooks/stripe"]) {
      expect((await request(app).post(path)).status, path).toBe(404);
    }
  });
});

describe("every member", () => {
  it("can share as many things of one kind as they like, and keep drafts", async () => {
    const { app } = await boot();
    const me = await request(app).get("/api/me").set("x-test-user", "user_freda");
    expect(me.body).toEqual({ member: expect.objectContaining({ username: "freda", is_admin: false }) });
    expect(JSON.stringify(me.body)).not.toMatch(/external_user_id|tier|limits|usage/);

    for (const title of ["The Odyssey", "Another", "And a third"]) {
      expect((await request(app).post("/api/picks").set("x-test-user", "user_freda").send({ kind: "movie", title })).status).toBe(201);
    }
    const draft = await request(app).post("/api/picks").set("x-test-user", "user_freda").send({ kind: "supermarket_product", title: "Oat milk", status: "draft" });
    expect(draft.status).toBe(201);
    expect((await request(app).get(`/api/picks/${draft.body.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/picks/${draft.body.id}`).set("x-test-user", "user_paula")).status).toBe(404);
    expect((await request(app).get(`/api/picks/${draft.body.id}`).set("x-test-user", "user_freda")).status).toBe(200);
    const feed = await request(app).get("/api/feed");
    expect(feed.body.picks.map((p: { title: string }) => p.title)).not.toContain("Oat milk");
  });

  it("rejects the fields that were removed", async () => {
    const { app } = await boot();
    const pick = await request(app).post("/api/picks").set("x-test-user", "user_freda").send({ kind: "book", title: "Dune" });
    for (const body of [{ season: 2025 }, { place: "London" }]) {
      expect((await request(app).patch(`/api/picks/${pick.body.id}`).set("x-test-user", "user_freda").send(body)).status).toBe(400);
    }
  });

  it("can change their own profile but not admin rights", async () => {
    const { app, fake } = await boot();
    expect((await request(app).patch("/api/me").set("x-test-user", "user_freda").send({ display_name: "Freda K", is_admin: true })).status).toBe(400);
    const ok = await request(app).patch("/api/me").set("x-test-user", "user_freda").send({ display_name: "Freda K", username: "freda-k" });
    expect(ok.status).toBe(200);
    const row = fake.schema.otts_members.rows.find((r) => r.external_user_id === "user_freda")!;
    expect(row).toMatchObject({ display_name: "Freda K", username: "freda-k", is_admin: false });
    expect((await request(app).patch("/api/me").set("x-test-user", "user_freda").send({ username: "paula" })).status).toBe(409);
  });
  it("keeps an email the member can add, change and clear, and never shows it to anyone else", async () => {
    const { app, fake } = await boot();
    const as = (u: string) => request(app).patch("/api/me").set("x-test-user", u);
    const row = () => fake.schema.otts_members.rows.find((r) => r.external_user_id === "user_freda")!;

    expect((await as("user_freda").send({ email: "not-an-email" })).status).toBe(400);
    const saved = await as("user_freda").send({ email: "  Freda@Example.COM " });
    expect(saved.status).toBe(200);
    expect(saved.body.email).toBe("freda@example.com");
    expect(row().email).toBe("freda@example.com");

    // Editing something else leaves the email alone.
    await as("user_freda").send({ display_name: "Freda K" });
    expect(row().email).toBe("freda@example.com");
    expect((await request(app).get("/api/me").set("x-test-user", "user_freda")).body.member.email).toBe("freda@example.com");

    // Nobody else sees it: not the public profile, not a pick's author.
    const pub = await request(app).get("/api/members/freda").set("x-test-user", "user_paula");
    expect(JSON.stringify(pub.body)).not.toContain("freda@example.com");

    const cleared = await as("user_freda").send({ email: "" });
    expect(cleared.status).toBe(200);
    expect(row().email).toBeNull();
  });
});

describe("images", () => {
  it("accepts a real image and refuses SVG or a disguised file, whatever the content type says", async () => {
    const { app, fake } = await boot();
    const ok = await upload(app, "user_freda");
    expect(ok.status).toBe(201);
    expect(fake.files.get(ok.body.id)).toMatchObject({ type: "image/png", description: `otts-member:${fake.schema.otts_members.rows[0].id}` });

    expect((await upload(app, "user_freda", SVG, "image/svg+xml")).status).toBe(400);
    expect((await upload(app, "user_freda", SVG, "image/png")).status).toBe(400);
    expect((await upload(app, "user_freda", Buffer.from("<!doctype html><script>"), "image/jpeg")).status).toBe(400);
    expect(fake.files.size).toBe(1);
  });

  it("attaches up to three of the member's own images, and no more", async () => {
    const { app } = await boot();
    const ids = [];
    for (let i = 0; i < 4; i++) ids.push((await upload(app, "user_freda")).body.id);
    const three = await request(app).post("/api/picks").set("x-test-user", "user_freda").send({ kind: "place", title: "Kew", images: ids.slice(0, 3) });
    expect(three.status).toBe(201);
    expect(three.body.images).toEqual(ids.slice(0, 3));
    const four = await request(app).post("/api/picks").set("x-test-user", "user_freda").send({ kind: "place", title: "Kew", images: ids });
    expect(four.status).toBe(400);
    const dupes = await request(app).post("/api/picks").set("x-test-user", "user_freda").send({ kind: "place", title: "Kew", images: [ids[0], ids[0]] });
    expect(dupes.status).toBe(400);
  });

  it("refuses someone else's upload, and a file outside the app's folder", async () => {
    const { app, fake } = await boot();
    const hers = (await upload(app, "user_paula")).body.id;
    expect((await request(app).post("/api/picks").set("x-test-user", "user_freda").send({ kind: "book", title: "Mine", images: [hers] })).status).toBe(400);

    const foreign = randomUUID();
    fake.files.set(foreign, { id: foreign, folder: OTHER_FOLDER_ID, description: null, type: "image/png", bytes: PNG });
    expect((await request(app).post("/api/picks").set("x-test-user", "user_freda").send({ kind: "book", title: "Mine", images: [foreign] })).status).toBe(400);
    expect((await request(app).get(`/api/images/${foreign}`)).status).toBe(404);
  });

  it("serves an image through the app with long-lived caching, at a fixed set of widths", async () => {
    const { app, fake } = await boot();
    const id = (await upload(app, "user_freda")).body.id;
    const res = await request(app).get(`/api/images/${id}?w=500`);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("image/webp");
    expect(res.headers["cache-control"]).toContain("immutable");
    expect(Buffer.from(res.body).subarray(0, 4)).toEqual(PNG.subarray(0, 4));
    await request(app).get(`/api/images/${id}?w=99999`);
    await request(app).get(`/api/images/${id}`);
    expect(fake.assetWidths).toEqual(["960", "1600", null]);
    expect((await request(app).get("/api/images/not-a-uuid")).status).toBe(404);
  });

  it("deletes an image when it is removed from a pick, and all of them with the pick", async () => {
    const { app, fake } = await boot();
    const [a, b] = [(await upload(app, "user_freda")).body.id, (await upload(app, "user_freda")).body.id];
    const pick = await request(app).post("/api/picks").set("x-test-user", "user_freda").send({ kind: "place", title: "Walk", images: [a, b] });
    const edited = await request(app).patch(`/api/picks/${pick.body.id}`).set("x-test-user", "user_freda").send({ images: [b] });
    expect(edited.body.images).toEqual([b]);
    expect([...fake.files.keys()]).toEqual([b]);
    expect((await request(app).delete(`/api/picks/${pick.body.id}`).set("x-test-user", "user_freda")).status).toBe(204);
    expect(fake.files.size).toBe(0);
  });

  it("removing every photo deletes their files and stores no list, so the pick no longer counts as having a picture", async () => {
    const { app, fake } = await boot();
    const a = (await upload(app, "user_freda")).body.id;
    const pick = await request(app).post("/api/picks").set("x-test-user", "user_freda").send({ kind: "place", title: "Walk", images: [a] });
    const edited = await request(app).patch(`/api/picks/${pick.body.id}`).set("x-test-user", "user_freda").send({ images: [] });
    expect(edited.body.images).toEqual([]);
    expect(fake.files.size).toBe(0);
    expect(fake.schema.otts_picks.rows[0].images).toBeNull();
    expect((await request(app).get("/api/feed?img=1")).body.picks).toEqual([]);
  });
});

describe("ownership over HTTP", () => {
  it("a member cannot edit or delete someone else's pick; an admin can", async () => {
    const { app, fake } = await boot();
    seedMember(fake, { external_user_id: "user_admin", username: "root", is_admin: true });
    const pick = await request(app).post("/api/picks").set("x-test-user", "user_paula").send({ kind: "place", title: "Kew Gardens" });

    expect((await request(app).patch(`/api/picks/${pick.body.id}`).set("x-test-user", "user_freda").send({ title: "Mine now" })).status).toBe(403);
    expect((await request(app).delete(`/api/picks/${pick.body.id}`).set("x-test-user", "user_freda")).status).toBe(403);
    expect((await request(app).patch(`/api/picks/${pick.body.id}`).set("x-test-user", "user_admin").send({ title: "Kew" })).status).toBe(200);
    expect((await request(app).delete(`/api/picks/${pick.body.id}`).set("x-test-user", "user_paula")).status).toBe(204);
    expect(fake.schema.otts_picks.rows).toHaveLength(0);
  });

  it("editing only the title leaves status untouched", async () => {
    const { app, fake } = await boot();
    const pick = await request(app).post("/api/picks").set("x-test-user", "user_paula").send({ kind: "book", title: "Draft", status: "draft", note: "keep me" });
    await request(app).patch(`/api/picks/${pick.body.id}`).set("x-test-user", "user_paula").send({ title: "Renamed" });
    expect(fake.schema.otts_picks.rows[0]).toMatchObject({ title: "Renamed", status: "draft", note: "keep me" });
  });
});

describe("security headers", () => {
  it("sends an explicit CSP that includes the Clerk host on a server-routed response", async () => {
    const { app } = await boot();
    const res = await request(app).get("/api/app-status");
    const csp = res.headers["content-security-policy"];
    expect(csp).toContain("script-src 'self' https://example-app.clerk.accounts.dev https://cdn.protect.clerk.com https://challenges.cloudflare.com");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("unsafe-inline' https://example");
  });

  it("refuses to preview a private address", async () => {
    const { app } = await boot();
    const res = await request(app).post("/api/link-preview").set("x-test-user", "user_freda").send({ url: "http://169.254.169.254/latest/meta-data" });
    expect(res.status).toBe(400);
  });
});

describe("Clerk webhook", () => {
  const sign = (body: string) => {
    const id = "msg_" + Math.random().toString(36).slice(2);
    const ts = new Date();
    const signature = new Webhook(CLERK_SECRET).sign(id, ts, body);
    return { "svix-id": id, "svix-timestamp": String(Math.floor(ts.getTime() / 1000)), "svix-signature": signature };
  };

  it("creates the member on user.created and is idempotent with the JIT path", async () => {
    const { app, fake } = await boot();
    const body = JSON.stringify({ type: "user.created", data: { id: "user_new", first_name: "Barack", last_name: "Obama", image_url: "https://img.clerk.com/x" } });
    const res = await request(app).post("/api/webhooks/clerk").set(sign(body)).set("content-type", "application/json").send(body);
    expect(res.status).toBe(200);
    const again = await request(app).get("/api/me").set("x-test-user", "user_new");
    expect(again.body.member.username).toBe("barack-obama");
    expect(fake.schema.otts_members.rows.filter((r) => r.external_user_id === "user_new")).toHaveLength(1);
  });

  it("prefills a new member's email from their primary address", async () => {
    const { app, fake } = await boot();
    const body = JSON.stringify({ type: "user.created", data: { id: "user_mail", first_name: "Mae", primary_email_address_id: "e2", email_addresses: [{ id: "e1", email_address: "old@x.com" }, { id: "e2", email_address: "Mae@Example.com" }] } });
    expect((await request(app).post("/api/webhooks/clerk").set(sign(body)).set("content-type", "application/json").send(body)).status).toBe(200);
    expect(fake.schema.otts_members.rows.find((r) => r.external_user_id === "user_mail")!.email).toBe("mae@example.com");
  });

  it("rejects a bad signature", async () => {
    const { app, fake } = await boot();
    const body = JSON.stringify({ type: "user.created", data: { id: "user_evil" } });
    const headers = { ...sign(body), "svix-signature": "v1,AAAA" };
    expect((await request(app).post("/api/webhooks/clerk").set(headers).send(body)).status).toBe(400);
    expect(fake.schema.otts_members.rows.some((r) => r.external_user_id === "user_evil")).toBe(false);
  });
});
