import request from "supertest";
import { FEEDBACK_APP } from "../shared/feedback.js";
import { currentSchema, type FakeSchema } from "./test/fake-directus.js";
import { afterEach, describe, expect, it } from "vitest";
import { setup as baseSetup } from "./test/helpers.js";

let cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanup.map((c) => c()));
  cleanup = [];
});
const setup = async (schema: FakeSchema) => {
  const s = await baseSetup(schema);
  cleanup.push(() => s.fake.close());
  return s;
};

const FIELDS = ["id", "app", "type", "message", "email", "source_host", "source_url", "page_title", "language", "viewport", "user_agent", "widget_version"];
const withFeedback = (): FakeSchema => ({ ...currentSchema(), feedback: { fields: FIELDS, rows: [], publicCreate: true } });

const widgetPayload = {
  app: "Something Else",
  source_host: "evil.example",
  source_url: "https://onethingtoshare.vercel.app/p/1",
  page_title: "Item",
  type: "idea",
  message: "Please add a dark mode",
  email: "",
  language: "en-GB",
  viewport: "390x844",
  user_agent: "test",
  widget_version: "1.3.1",
  status: "done",
  notes: "x",
};

describe("POST /api/feedback/items/feedback", () => {
  it("forwards the widget's message without the app's token, with the app and host set by the server", async () => {
    const { app, fake } = await setup(withFeedback());
    await request(app).post("/api/feedback/items/feedback").send(widgetPayload).expect(204);
    const [row] = fake.schema.feedback.rows;
    expect(row).toMatchObject({ app: FEEDBACK_APP, type: "idea", message: "Please add a dark mode", email: null, source_url: "https://onethingtoshare.vercel.app/p/1" });
    expect(row.source_host).not.toBe("evil.example");
    expect(row).not.toHaveProperty("status");
    expect(row).not.toHaveProperty("notes");
  });

  it("works for visitors who aren't signed in", async () => {
    const { app } = await setup(withFeedback());
    await request(app).post("/api/feedback/items/feedback").send({ message: "Nice site" }).expect(204);
  });

  it("refuses empty, oversized or badly typed messages", async () => {
    const { app, fake } = await setup(withFeedback());
    await request(app).post("/api/feedback/items/feedback").send({ message: "x" }).expect(400);
    await request(app).post("/api/feedback/items/feedback").send({ message: "y".repeat(2001) }).expect(400);
    await request(app).post("/api/feedback/items/feedback").send({ message: "Hello there", type: "spam" }).expect(400);
    await request(app).post("/api/feedback/items/feedback").send({ message: "Hello there", email: "not-an-email" }).expect(400);
    expect(fake.schema.feedback.rows).toHaveLength(0);
  });

  it("answers 502 when Directus refuses, so the widget shows its error", async () => {
    const { app } = await setup({ ...currentSchema(), feedback: { fields: FIELDS, rows: [] } });
    await request(app).post("/api/feedback/items/feedback").send({ message: "Hello there" }).expect(502);
  });
});
