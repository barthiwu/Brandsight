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
    expect(lines[0].length).toBeLessThanOrEqual(400);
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

import { attentionFindings } from "@/lib/report/findingsView";
import { dropBlockedRowsCoveredByScreenshots, type SocialEvidenceRow } from "@/lib/evidence/socialProfileParse";

describe("what needs attention", () => {
  it("shows weaknesses first, then opportunities, never strengths", () => {
    const f = (type: "strength" | "weakness" | "opportunity", n: string) => ({ type, n });
    const out = attentionFindings([f("strength", "s"), f("opportunity", "o1"), f("weakness", "w1"), f("opportunity", "o2")], 5);
    expect(out.map((x) => x.n)).toEqual(["w1", "o1", "o2"]);
  });

  it("caps the list and is empty only when there is truly nothing to improve", () => {
    expect(attentionFindings(Array.from({ length: 9 }, () => ({ type: "weakness" as const })), 5)).toHaveLength(5);
    expect(attentionFindings([{ type: "strength" as const }])).toEqual([]);
  });
});

describe("limits wording and screenshot coverage", () => {
  const raw = (who: string) =>
    `Public profile of ${who} on Instagram @x could not be read: Instagram showed a login page instead of the public profile. Nothing about this profile was assumed. Uploading screenshots of the profile page and recent posts is the reliable way to include it.`;

  it("rewrites a blocked-profile row into one short line that is never cut mid-sentence", () => {
    const [own, rival] = summarizeEvidenceLimits(
      [
        { evidence_status: "unavailable", content: raw("the business") },
        { evidence_status: "unavailable", content: raw('competitor "Rival Co"') },
      ],
      8,
      "deep"
    );
    expect(own).toBe("Your Instagram @x profile could not be read directly: the platform blocks automated visitors. Upload screenshots of it to include it.");
    expect(rival).toContain("The Instagram");
    expect(rival).toContain("profile of competitor Rival Co could not be read directly");
    expect(rival).not.toContain('"');
    expect(rival.endsWith("…")).toBe(false);
  });

  it("cuts other long text at a sentence boundary", () => {
    const text = `${"A full sentence here. ".repeat(30)}`;
    const [line] = summarizeEvidenceLimits([{ evidence_status: "unavailable", content: text }]);
    expect(line.length).toBeLessThanOrEqual(400);
    expect(line.endsWith(".")).toBe(true);
  });

  const blocked = (kind: "brand" | "competitor", name: string): SocialEvidenceRow => ({
    dimension: kind === "brand" ? "social" : "competition",
    source_type: kind === "brand" ? "social" : "competitor",
    source_reference: "u",
    content: "x",
    evidence_status: "unavailable",
    confidence: "low",
    owner: { kind, name },
    blocked: true,
  });

  it("drops a blocked-profile row when that profile's screenshots were analysed, and keeps the rest", () => {
    const rows = [blocked("brand", "Blitz"), blocked("competitor", "Creamcity"), blocked("competitor", "Frontline")];
    const kept = dropBlockedRowsCoveredByScreenshots(rows, [
      { kind: "social_screenshot", evidence_status: "observed", source_reference: "a.png" },
      { kind: "competitor_screenshot", evidence_status: "observed", source_reference: "Creamcity" },
    ]);
    expect(kept.map((r) => r.owner?.name)).toEqual(["Frontline"]);
  });

  it("covers only the account a screenshot was tied to", () => {
    const own = (profileId: string): SocialEvidenceRow => ({ ...blocked("brand", "Blitz"), profileId });
    const kept = dropBlockedRowsCoveredByScreenshots([own("ig"), own("tt")], [
      { kind: "social_screenshot", evidence_status: "observed", source_reference: "a.png", profile_id: "ig" },
    ]);
    expect(kept.map((r) => r.profileId)).toEqual(["tt"]);
  });

  it("treats an untagged older screenshot as covering every own account", () => {
    const own = (profileId: string): SocialEvidenceRow => ({ ...blocked("brand", "Blitz"), profileId });
    const kept = dropBlockedRowsCoveredByScreenshots([own("ig"), own("tt")], [
      { kind: "social_screenshot", evidence_status: "observed", source_reference: "a.png", profile_id: null },
    ]);
    expect(kept).toHaveLength(0);
  });

  it("keeps everything when screenshots were unavailable or absent", () => {
    const rows = [blocked("brand", "Blitz"), blocked("competitor", "Creamcity")];
    expect(dropBlockedRowsCoveredByScreenshots(rows, [])).toHaveLength(2);
    expect(dropBlockedRowsCoveredByScreenshots(rows, [{ kind: "social_screenshot", evidence_status: "unavailable", source_reference: "a" }])).toHaveLength(2);
  });
});
