import { describe, expect, it } from "vitest";
import { normalizeActionPlan } from "@/lib/report/actionPlan";

const item = (title: string) => ({
  title,
  whyItMatters: "why",
  actionSteps: ["step one", "step two"],
  expectedImpact: "high",
  difficulty: "low",
});

describe("normalizeActionPlan", () => {
  it("returns every non-empty section in display order, with steps", () => {
    const sections = normalizeActionPlan({
      fixFirst: [item("A")],
      week1: [item("B")],
      week2: [],
      week3: [item("C")],
      week4: [item("D")],
    });
    expect(sections.map((s) => s.label)).toEqual(["Fix First", "Week 1", "Week 3", "Week 4"]);
    expect(sections[0].items[0].actionSteps).toEqual(["step one", "step two"]);
    expect(sections[0].items[0].expectedImpact).toBe("high");
  });

  it("degrades to nothing for legacy or malformed values", () => {
    expect(normalizeActionPlan([])).toEqual([]);
    expect(normalizeActionPlan(null)).toEqual([]);
    expect(normalizeActionPlan("nope")).toEqual([]);
    expect(normalizeActionPlan({ fixFirst: "nope" })).toEqual([]);
  });

  it("skips items without a title and tolerates missing steps", () => {
    const sections = normalizeActionPlan({
      fixFirst: [{ whyItMatters: "x" }, { title: "Only title" }, { title: "Bad steps", actionSteps: [1, "ok", ""] }],
    });
    expect(sections[0].items.map((i) => i.title)).toEqual(["Only title", "Bad steps"]);
    expect(sections[0].items[0].actionSteps).toEqual([]);
    expect(sections[0].items[1].actionSteps).toEqual(["ok"]);
  });
});
