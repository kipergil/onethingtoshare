import Stripe from "stripe";
import request from "supertest";
import { Webhook } from "svix";
import { afterEach, describe, expect, it } from "vitest";
import { createBilling } from "./lib/stripe.js";
import { currentSchema } from "./test/fake-directus.js";
import { seedMember, setup } from "./test/helpers.js";

let cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanup.map((c) => c()));
  cleanup = [];
});

const CLERK_SECRET = "whsec_" + Buffer.from("clerk-test-secret-0123456789").toString("base64");
const STRIPE_SECRET = "whsec_stripe_test";

async function boot() {
  const billing = createBilling({ webhookSecret: STRIPE_SECRET, appUrl: "http://app.test" });
  const ctx = await setup(currentSchema(), { billing, env: { clerkWebhookSecret: CLERK_SECRET, stripeWebhookSecret: STRIPE_SECRET } });
  cleanup.push(ctx.fake.close);
  const free = seedMember(ctx.fake, { external_user_id: "user_free", username: "freda" });
  const plus = seedMember(ctx.fake, { external_user_id: "user_plus", username: "paula", tier: "plus", stripe_customer_id: "cus_paula" });
  return { ...ctx, free, plus };
}

describe("signed-out visitor", () => {
  it("can read the feed, profiles and pricing config but nothing personal", async () => {
    const { app } = await boot();
    expect((await request(app).get("/api/feed")).status).toBe(200);
    expect((await request(app).get("/api/feed?kind=book")).status).toBe(200);
    expect((await request(app).get("/api/feed?kind=car")).status).toBe(400);
    expect((await request(app).get("/api/members/freda")).status).toBe(200);
    expect((await request(app).get("/api/config")).body).toEqual({ billingEnabled: false });
    for (const [method, path] of [["get", "/api/me"], ["get", "/api/me/picks"], ["post", "/api/picks"], ["patch", "/api/picks/x"], ["delete", "/api/picks/x"], ["post", "/api/link-preview"], ["post", "/api/billing/checkout"]] as const) {
      expect((await request(app)[method](path).send({})).status, `${method} ${path}`).toBe(401);
    }
  });
});

describe("free member", () => {
  it("sees free limits, can share one thing per kind, and is refused the second and drafts", async () => {
    const { app } = await boot();
    const me = await request(app).get("/api/me").set("x-test-user", "user_free");
    expect(me.body.limits).toEqual({ picksPerKindPerSeason: 1, picksPerDay: 10, drafts: false });
    expect(me.body.member).toMatchObject({ username: "freda", tier: "free", has_billing: false });
    expect(JSON.stringify(me.body)).not.toContain("external_user_id");

    const first = await request(app).post("/api/picks").set("x-test-user", "user_free").send({ kind: "movie", title: "The Odyssey" });
    expect(first.status).toBe(201);
    const second = await request(app).post("/api/picks").set("x-test-user", "user_free").send({ kind: "movie", title: "Another" });
    expect(second.status).toBe(409);
    expect(second.body.code).toBe("quota_exceeded");
    const draft = await request(app).post("/api/picks").set("x-test-user", "user_free").send({ kind: "book", title: "Draft", status: "draft" });
    expect(draft.status).toBe(403);
    expect(draft.body.code).toBe("feature_locked");

    const usage = await request(app).get("/api/me").set("x-test-user", "user_free");
    expect(usage.body.usage.byKind).toEqual({ movie: 1 });
  });

  it("can change their own profile but never their tier", async () => {
    const { app, fake } = await boot();
    const res = await request(app).patch("/api/me").set("x-test-user", "user_free").send({ display_name: "Freda K", tier: "plus" });
    expect(res.status).toBe(400);
    const ok = await request(app).patch("/api/me").set("x-test-user", "user_free").send({ display_name: "Freda K", username: "freda-k" });
    expect(ok.status).toBe(200);
    const row = fake.schema.otts_members.rows.find((r) => r.external_user_id === "user_free")!;
    expect(row).toMatchObject({ display_name: "Freda K", username: "freda-k", tier: "free" });
    const taken = await request(app).patch("/api/me").set("x-test-user", "user_free").send({ username: "paula" });
    expect(taken.status).toBe(409);
  });

  it("is told billing is unavailable rather than erroring when Stripe isn't configured", async () => {
    const { app } = await boot();
    expect((await request(app).post("/api/billing/checkout").set("x-test-user", "user_free")).status).toBe(503);
  });
});

describe("plus member", () => {
  it("sees plus limits and can keep drafts that strangers cannot see", async () => {
    const { app } = await boot();
    const me = await request(app).get("/api/me").set("x-test-user", "user_plus");
    expect(me.body.limits.drafts).toBe(true);
    expect(me.body.member.has_billing).toBe(true);

    const draft = await request(app).post("/api/picks").set("x-test-user", "user_plus").send({ kind: "book", title: "Secret", status: "draft" });
    expect(draft.status).toBe(201);
    for (let i = 0; i < 4; i++) {
      expect((await request(app).post("/api/picks").set("x-test-user", "user_plus").send({ kind: "book", title: `B${i}` })).status).toBe(201);
    }
    expect((await request(app).post("/api/picks").set("x-test-user", "user_plus").send({ kind: "book", title: "B6" })).status).toBe(409);

    expect((await request(app).get(`/api/picks/${draft.body.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/picks/${draft.body.id}`).set("x-test-user", "user_free")).status).toBe(404);
    expect((await request(app).get(`/api/picks/${draft.body.id}`).set("x-test-user", "user_plus")).status).toBe(200);
    const profile = await request(app).get("/api/members/paula");
    expect(profile.body.picks.map((p: { title: string }) => p.title)).not.toContain("Secret");
    const feed = await request(app).get("/api/feed");
    expect(feed.body.picks.map((p: { title: string }) => p.title)).not.toContain("Secret");
  });
});

describe("ownership over HTTP", () => {
  it("a member cannot edit or delete someone else's pick; an admin can", async () => {
    const { app, fake } = await boot();
    seedMember(fake, { external_user_id: "user_admin", username: "root", is_admin: true });
    const pick = await request(app).post("/api/picks").set("x-test-user", "user_plus").send({ kind: "place", title: "Kew Gardens" });

    expect((await request(app).patch(`/api/picks/${pick.body.id}`).set("x-test-user", "user_free").send({ title: "Mine now" })).status).toBe(403);
    expect((await request(app).delete(`/api/picks/${pick.body.id}`).set("x-test-user", "user_free")).status).toBe(403);
    expect((await request(app).patch(`/api/picks/${pick.body.id}`).set("x-test-user", "user_admin").send({ title: "Kew" })).status).toBe(200);
    expect((await request(app).delete(`/api/picks/${pick.body.id}`).set("x-test-user", "user_plus")).status).toBe(204);
    expect(fake.schema.otts_picks.rows).toHaveLength(0);
  });

  it("editing only the title leaves status untouched", async () => {
    const { app, fake } = await boot();
    const pick = await request(app).post("/api/picks").set("x-test-user", "user_plus").send({ kind: "book", title: "Draft", status: "draft", note: "keep me" });
    await request(app).patch(`/api/picks/${pick.body.id}`).set("x-test-user", "user_plus").send({ title: "Renamed" });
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
    const res = await request(app).post("/api/link-preview").set("x-test-user", "user_free").send({ url: "http://169.254.169.254/latest/meta-data" });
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

  it("rejects a bad signature", async () => {
    const { app, fake } = await boot();
    const body = JSON.stringify({ type: "user.created", data: { id: "user_evil" } });
    const headers = { ...sign(body), "svix-signature": "v1,AAAA" };
    expect((await request(app).post("/api/webhooks/clerk").set(headers).send(body)).status).toBe(400);
    expect(fake.schema.otts_members.rows.some((r) => r.external_user_id === "user_evil")).toBe(false);
  });
});

describe("Stripe webhook — the only writer of tier", () => {
  const stripe = new Stripe("sk_test_unused");
  const signed = (event: object) => {
    const payload = JSON.stringify(event);
    return { payload, header: stripe.webhooks.generateTestHeaderString({ payload, secret: STRIPE_SECRET }) };
  };

  it("upgrades on checkout and downgrades when the subscription ends", async () => {
    const { app, fake, free } = await boot();
    const done = signed({ id: "evt_1", type: "checkout.session.completed", data: { object: { mode: "subscription", client_reference_id: free.id, customer: "cus_freda" } } });
    expect((await request(app).post("/api/webhooks/stripe").set("stripe-signature", done.header).send(done.payload)).status).toBe(200);
    expect(fake.schema.otts_members.rows.find((r) => r.id === free.id)).toMatchObject({ tier: "plus", stripe_customer_id: "cus_freda" });

    const ended = signed({ id: "evt_2", type: "customer.subscription.deleted", data: { object: { customer: "cus_freda", status: "canceled" } } });
    await request(app).post("/api/webhooks/stripe").set("stripe-signature", ended.header).send(ended.payload);
    expect(fake.schema.otts_members.rows.find((r) => r.id === free.id)!.tier).toBe("free");
  });

  it("rejects an unsigned event", async () => {
    const { app, fake, free } = await boot();
    const payload = JSON.stringify({ type: "checkout.session.completed", data: { object: { mode: "subscription", client_reference_id: free.id, customer: "cus_x" } } });
    expect((await request(app).post("/api/webhooks/stripe").set("stripe-signature", "t=1,v1=bad").send(payload)).status).toBe(400);
    expect(fake.schema.otts_members.rows.find((r) => r.id === free.id)!.tier).toBe("free");
  });
});
