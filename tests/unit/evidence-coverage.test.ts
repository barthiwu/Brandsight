import { describe, expect, it } from "vitest";
import {
  EVIDENCE_REQUIRED,
  NOT_SCORED_REASON,
  confidenceCeilingForCoverage,
  dimensionsToLeaveUnscored,
  dimensionsWithObservedEvidence,
} from "@/lib/scoring/coverage";
import { describeCoverage, summarizeEvidenceLimits } from "@/lib/report/evidenceLimits";
import { ALL_DIMENSION_KEYS, DIMENSION_LABELS } from "@/lib/scoring/dimensions";

describe("evidence coverage", () => {
  it("leaves unobserved dimensions unscored in a Deep audit: owner answers alone don't count", () => {
    const rows = [
      { dimension: "positioning" as const, evidence_status: "provided" },
      { dimension: "audience" as const, evidence_status: "provided" },
      { dimension: "social" as const, evidence_status: "provided" },
      { dimension: "digital" as const, evidence_status: "unavailable" },
      { dimension: "competition" as const, evidence_status: "provided" },
    ];
    expect(dimensionsToLeaveUnscored(rows, "deep").sort()).toEqual([...EVIDENCE_REQUIRED].sort());
  });

  it("an observed social screenshot covers social, content, messaging and visual, but not digital or competition", () => {
    const rows = [
      { dimension: "social" as const, evidence_status: "observed", supports_dimensions: ["content", "messaging", "visual"] as const },
    ].map((r) => ({ ...r, supports_dimensions: [...r.supports_dimensions] }));
    expect(dimensionsToLeaveUnscored(rows, "deep").sort()).toEqual(["competition", "digital"]);
  });

  it("an invoice (inferred, not observed) does not make Visual Brand scorable", () => {
    const rows = [{ dimension: "visual" as const, evidence_status: "inferred", supports_dimensions: [] }];
    expect(dimensionsToLeaveUnscored(rows, "deep")).toContain("visual");
  });

  it("an observed competitor row (screenshots, a read profile or a fetched site) makes competition scorable", () => {
    expect(dimensionsWithObservedEvidence([{ dimension: "competition", evidence_status: "observed" }]).has("competition")).toBe(true);
    expect(dimensionsWithObservedEvidence([{ dimension: "competition", evidence_status: "unavailable" }]).has("competition")).toBe(false);
  });

  it("never restricts a Quick audit, which is owner-reported by design", () => {
    expect(dimensionsToLeaveUnscored([], "quick")).toEqual([]);
  });

  it("every dimension that can be left unscored has a plain reason that says what to add", () => {
    for (const key of EVIDENCE_REQUIRED) expect(NOT_SCORED_REASON[key]).toMatch(/not scored/i);
  });

  it("caps overall confidence by how much was scored", () => {
    expect(confidenceCeilingForCoverage(8)).toBe("high");
    expect(confidenceCeilingForCoverage(7)).toBe("high");
    expect(confidenceCeilingForCoverage(6)).toBe("medium");
    expect(confidenceCeilingForCoverage(5)).toBe("medium");
    expect(confidenceCeilingForCoverage(4)).toBe("low");
  });
});

describe("report coverage and limits", () => {
  const dims = (scores: Record<string, number | null>) => Object.entries(scores).map(([dimension_key, score]) => ({ dimension_key, score }));

  it("describes partial coverage, naming what was left out", () => {
    const all: Record<string, number | null> = Object.fromEntries(ALL_DIMENSION_KEYS.map((k) => [k, 60]));
    all.competition = null;
    all.digital = null;
    const c = describeCoverage(dims(all), DIMENSION_LABELS, ALL_DIMENSION_KEYS);
    expect(c?.line).toBe("Based on 6 of 8 dimensions");
    expect(c?.unscored).toEqual(["Digital Presence", "Competitive Position"]);
  });

  it("says nothing when everything was scored, or nothing was", () => {
    const full = Object.fromEntries(ALL_DIMENSION_KEYS.map((k) => [k, 60]));
    expect(describeCoverage(dims(full), DIMENSION_LABELS, ALL_DIMENSION_KEYS)).toBeNull();
    const none = Object.fromEntries(ALL_DIMENSION_KEYS.map((k) => [k, null]));
    expect(describeCoverage(dims(none), DIMENSION_LABELS, ALL_DIMENSION_KEYS)).toBeNull();
  });

  it("lists only unavailable evidence, de-duplicated, with the platform boilerplate made readable", () => {
    const lines = summarizeEvidenceLimits([
      { evidence_status: "observed", content: "Seen it." },
      { evidence_status: "unavailable", content: "BrandSight V1 does not authenticate against social platform APIs, so post content cannot be observed." },
      { evidence_status: "unavailable", content: "No website URL provided." },
      { evidence_status: "unavailable", content: "No website URL provided." },
      { evidence_status: "unavailable", content: "Public profile of competitor \"Rival\" on Instagram @rival could not be read: Instagram showed a login page. Uploading screenshots is the reliable way." },
      { evidence_status: "unavailable", content: null },
    ]);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatch(/block automated reading/);
    expect(lines[1]).toMatch(/website could not be assessed/);
    expect(lines[2]).toContain("Rival");
  });

  it("truncates very long lines and caps the list", () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({ evidence_status: "unavailable", content: `Item ${i} ${"x".repeat(500)}` }));
    const lines = summarizeEvidenceLimits(rows, 5);
    expect(lines).toHaveLength(5);
    expect(lines[0].length).toBeLessThanOrEqual(280);
  });
});

import { evidenceRulesFor } from "@/lib/ai/pipeline/evidenceRules";
import { QUICK_AUDIT_LIMIT } from "@/lib/report/evidenceLimits";

describe("evidence rules by audit type", () => {
  it("a Quick audit is scored from the owner's answers and must not null out dimensions for lack of observation", () => {
    const rules = evidenceRulesFor("quick");
    expect(rules).toMatch(/QUICK audit/);
    expect(rules).toMatch(/do not return null just because nothing was independently observed/);
    expect(rules).not.toMatch(/need something actually OBSERVED/);
  });

  it("a Deep audit requires observed evidence for the six evidence-based dimensions", () => {
    const rules = evidenceRulesFor("deep");
    expect(rules).toMatch(/DEEP audit/);
    expect(rules).toMatch(/need something actually OBSERVED/);
  });

  it("a Quick report explains itself in one line instead of listing unread profiles", () => {
    expect(summarizeEvidenceLimits([{ evidence_status: "unavailable", content: "No website URL provided." }], 8, "quick")).toEqual([QUICK_AUDIT_LIMIT]);
  });
});
