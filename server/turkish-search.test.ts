/**
 * Searching in Turkish or English: typed with or without Turkish letters, in either language,
 * and by tag name in either language. Translations on save, and what happens when they fail.
 */
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { currentSchema, oldSchema } from "./test/fake-directus.js";
import { seedMember, setup } from "./test/helpers.js";
import type { Translator } from "./lib/translate.js";

let cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanup.map((c) => c()));
  cleanup = [];
});

const ada = { "x-test-user": "user_ada" };

/** A stand-in for Claude: Turkish for the pecans, English for the sucuk, the title as is otherwise. */
const fakeTranslator: Translator = async (items) =>
  items.map((i) => ({
    id: i.id,
    title_tr: i.title === "Waitrose Roasted Pecans" ? "Waitrose Kavrulmuş Pekan Cevizi" : i.title,
    title_en: i.title === "Afyon Manda Sucuğu" ? "Afyon Water Buffalo Sucuk" : i.title,
    note_tr: i.note ?? null,
    note_en: i.note ?? null,
  }));

async function boot(translator: Translator | null = fakeTranslator, schema = currentSchema()) {
  const ctx = await setup(schema, { deps: { translator } });
  cleanup.push(ctx.fake.close);
  seedMember(ctx.fake, { external_user_id: "user_ada", username: "ada" });
  const share = (body: Record<string, unknown>) => request(ctx.app).post("/api/picks").set(ada).send(body);
  const search = async (q: string) =>
    ((await request(ctx.app).get(`/api/feed?q=${encodeURIComponent(q)}`)).body.picks as Array<{ title: string }>).map((p) => p.title).sort();
  const row = (title: string) => ctx.fake.schema.otts_picks.rows.find((r) => r.title === title)!;
  return { ...ctx, share, search, row };
}

describe("Turkish and English search", () => {
  it("finds a pick typed without Turkish letters, in the other language, and by tag in either language", async () => {
    const { share, search } = await boot();
    await share({ kind: "supermarket_product", title: "Afyon Manda Sucuğu", categories: ["deli"] });
    await share({ kind: "supermarket_product", title: "Waitrose Roasted Pecans", categories: ["snacks"] });
    await share({ kind: "place", title: "Simit Sarayı", categories: ["bakery"] });
    expect(await search("sucugu")).toEqual(["Afyon Manda Sucuğu"]);
    expect(await search("SUCUĞU")).toEqual(["Afyon Manda Sucuğu"]);
    expect(await search("buffalo")).toEqual(["Afyon Manda Sucuğu"]);
    expect(await search("ceviz")).toEqual(["Waitrose Roasted Pecans"]);
    expect(await search("fırın")).toEqual(["Simit Sarayı"]);
    expect(await search("firin")).toEqual(["Simit Sarayı"]);
    expect(await search("bakery")).toEqual(["Simit Sarayı"]);
    expect(await search("sarayi")).toEqual(["Simit Sarayı"]);
    // Every word must match.
    expect(await search("waitrose ceviz")).toEqual(["Waitrose Roasted Pecans"]);
    expect(await search("waitrose sucuk")).toEqual([]);
  });

  it("rewrites the search text and the translations when the title changes, and only then", async () => {
    const translate = vi.fn(fakeTranslator);
    const { share, app, row } = await boot(translate);
    const id = (await share({ kind: "supermarket_product", title: "Roasted nuts" })).body.id;
    expect(translate).toHaveBeenCalledTimes(1);
    await request(app).patch(`/api/picks/${id}`).set(ada).send({ creator: "Waitrose" });
    expect(translate).toHaveBeenCalledTimes(1);
    expect(row("Roasted nuts").search_text).toContain("waitrose");
    await request(app).patch(`/api/picks/${id}`).set(ada).send({ title: "Waitrose Roasted Pecans" });
    expect(translate).toHaveBeenCalledTimes(2);
    expect(row("Waitrose Roasted Pecans")).toMatchObject({ title_tr: "Waitrose Kavrulmuş Pekan Cevizi" });
    expect(row("Waitrose Roasted Pecans").search_text).toContain("ceviz");
  });

  it("saves without translations when the translator fails, clearing the stale ones on an edit", async () => {
    const { share, app, row, search } = await boot(async () => {
      throw new Error("no credit");
    });
    const res = await share({ kind: "supermarket_product", title: "Fıstık" });
    expect(res.status).toBe(201);
    expect(await search("fistik")).toEqual(["Fıstık"]);
    Object.assign(row("Fıstık"), { title_tr: "Fıstık", title_en: "Pistachio" });
    await request(app).patch(`/api/picks/${res.body.id}`).set(ada).send({ title: "Antep Fıstığı" });
    expect(row("Antep Fıstığı")).toMatchObject({ title_tr: null, title_en: null });
  });

  it("still searches by title before the migration adds the search text", async () => {
    const { share, search } = await boot(null, oldSchema());
    await share({ kind: "book", title: "Dune" });
    expect(await search("dune")).toEqual(["Dune"]);
  });
});
