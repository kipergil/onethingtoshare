import { describe, expect, it } from "vitest";
import { keepMyOne, myOneLabel, planMyOne, type MyOneHolder } from "./my-one.js";

const h = (id: string, my_one: string[] = [], former_my_one: string[] = []): MyOneHolder => ({ id, title: id.toUpperCase(), my_one, former_my_one });

describe("planMyOne", () => {
  it("takes a slot from the pick that held it, which keeps it as 'previously'", () => {
    const plan = planMyOne(h("b"), ["drama"], [h("a", ["drama", "*"]), h("c", ["romance"])]);
    expect(plan.target).toEqual({ my_one: ["drama"], former_my_one: [] });
    expect(plan.displaced).toEqual([{ id: "a", title: "A", lost: ["drama"], my_one: ["*"], former_my_one: ["drama"] }]);
  });

  it("giving a slot up replaces no one, and taking one back clears its 'previously'", () => {
    expect(planMyOne(h("a", ["drama", "*"]), ["*"], [h("b", ["romance"])])).toEqual({ target: { my_one: ["*"], former_my_one: [] }, displaced: [] });
    expect(planMyOne(h("a", [], ["drama"]), ["drama"], []).target).toEqual({ my_one: ["drama"], former_my_one: [] });
  });

  it("a slot the pick already holds moves no one", () => {
    expect(planMyOne(h("a", ["drama"]), ["drama"], [h("b", ["drama"])]).displaced).toEqual([]);
  });
});

describe("keepMyOne / myOneLabel", () => {
  it("keeps the overall slot and the pick's own tags only, overall first", () => {
    expect(keepMyOne("movie", ["drama"], ["drama", "*", "romance", "pantry", "drama"])).toEqual(["*", "drama"]);
  });
  it("names the slots", () => {
    expect(myOneLabel("movie", "*")).toBe("Overall film");
    expect(myOneLabel("movie", "drama")).toBe("Drama");
  });
});
