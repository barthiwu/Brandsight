import { describe, expect, it } from "vitest";
import { confidenceFromEvidence, evidencePoints, type ConfidenceRow } from "@/lib/scoring/evidenceConfidence";

const row = (over: Partial<ConfidenceRow>): ConfidenceRow => ({ dimension: "social", evidence_status: "observed", confidence: "medium", ...over });

describe("evidence-based confidence", () => {
  it("is low with no observed evidence and ignores provided, inferred and unavailable rows", () => {
    const rows = [row({ evidence_status: "provided" }), row({ evidence_status: "inferred" }), row({ evidence_status: "unavailable" })];
    expect(confidenceFromEvidence("social", rows)).toBe("low");
    expect(evidencePoints("social", rows)).toBe(0);
  });

  it("rises with more observed rows about the dimension", () => {
    expect(confidenceFromEvidence("social", [row({})])).toBe("low"); // 0.7 points
    expect(confidenceFromEvidence("social", [row({}), row({})])).toBe("low"); // 1.4, just under the bar
    expect(confidenceFromEvidence("social", [row({}), row({}), row({})])).toBe("medium"); // 2.1
    expect(confidenceFromEvidence("social", Array.from({ length: 9 }, () => row({})))).toBe("high");
  });

  it("counts rows that only inform a dimension at half weight", () => {
    const support = row({ dimension: "social", supports_dimensions: ["visual"], confidence: "high" });
    expect(evidencePoints("visual", [support])).toBe(0.5);
    expect(evidencePoints("social", [support])).toBe(1);
  });

  it("never gives competition more than medium, however much was seen", () => {
    const many = Array.from({ length: 12 }, () => row({ dimension: "competition", confidence: "high" }));
    expect(confidenceFromEvidence("competition", many)).toBe("medium");
    expect(confidenceFromEvidence("visual", many.map((r) => ({ ...r, dimension: "visual" as const })))).toBe("high");
  });
});
