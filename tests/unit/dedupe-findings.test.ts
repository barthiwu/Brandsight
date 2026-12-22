import { describe, expect, it } from "vitest";
import { dedupeFindings } from "@/lib/ai/pipeline/dedupeFindings";

const weakness = (title: string, description: string) => ({ type: "weakness", title, description });

describe("dedupeFindings", () => {
  it("drops the real duplicate seen in a live audit (different titles, same claim)", () => {
    const a = weakness(
      "Prospects do not clearly recognize the business's difference",
      "The owner reports that prospective customers do not clearly see how Blitz Designs and Interiors differs from other Lagos designers. The owner's construction knowledge may offer a basis for differentiation, but its distinctiveness in the market has not been established."
    );
    const b = weakness(
      "Perceived differentiation is unclear to prospective customers",
      "The owner reports that prospects do not clearly see how the business differs from other Lagos designers. No website copy, social posts, or other message samples were provided, so the wording or consistency that may contribute to this perception cannot be assessed."
    );
    expect(dedupeFindings([a, b])).toEqual([a]);
  });

  it("keeps distinct findings", () => {
    const a = weakness("Few posts", "The owner reports posting a few times per month and mostly finished-project videos.");
    const b = weakness("No pricing guide", "The information provided lists services but does not explain scope, pricing, or starting steps.");
    expect(dedupeFindings([a, b])).toEqual([a, b]);
  });

  it("never merges across types", () => {
    const strength = { type: "strength", title: "s", description: "The owner reports customers value seeing their ideas realized at home." };
    const weak = { type: "weakness", title: "w", description: "The owner reports customers value seeing their ideas realized at home." };
    expect(dedupeFindings([strength, weak])).toEqual([strength, weak]);
  });

  it("treats a weakness and an opportunity about the same thing as one, keeping the weakness", () => {
    const text = "The visible messaging gives no concrete customer outcome, only a broad design idea.";
    const opp = { type: "opportunity", title: "o", description: text };
    const weak = { type: "weakness", title: "w", description: text };
    expect(dedupeFindings([opp, weak])).toEqual([weak]);
    expect(dedupeFindings([weak, opp])).toEqual([weak]);
  });

  it("preserves order and handles empty input", () => {
    expect(dedupeFindings([])).toEqual([]);
    const only = weakness("t", "A single finding about something unique.");
    expect(dedupeFindings([only])).toEqual([only]);
  });
});
