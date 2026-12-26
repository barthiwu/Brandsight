import { describe, expect, it } from "vitest";
import {
  PROSPECT_QUESTIONS,
  PROSPECT_SECTIONS,
  isSectionComplete,
  isUnknownAnswer,
  questionsForSection,
  requiredQuestionKeys,
  sectionsFor,
} from "@/lib/questions/config";
import { validateAuditReadiness } from "@/lib/questions/validate";
import { UNDETERMINED, buildProspectInput, observed } from "@/lib/ai/pipeline/prospectInput";
import { OUTSIDE_IN_RULES, runWithAuditSource, withAuditSourceRules } from "@/lib/ai/auditSource";
import { summarizeEvidenceLimits, toThirdPerson } from "@/lib/report/evidenceLimits";

const BASICS = { business_name: "Acme", industry: "Interiors", country: "Nigeria", business_description: "Designs homes." };

describe("prospect question set", () => {
  it("has unique keys, only known sections, and no insider-only questions", () => {
    const keys = PROSPECT_QUESTIONS.map((q) => q.question_key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const q of PROSPECT_QUESTIONS) expect(PROSPECT_SECTIONS).toContain(q.section);
    expect(sectionsFor("prospect")).not.toContain("objectives");
    for (const insider of ["primary_objective", "biggest_marketing_challenge", "marketing_team_size", "marketing_budget_range", "customer_problem"]) {
      expect(keys).not.toContain(insider);
    }
  });

  it("requires only the public basics", () => {
    expect(requiredQuestionKeys("prospect").sort()).toEqual(["business_description", "business_name", "country", "industry"]);
  });

  it("is complete section-by-section with just the basics", () => {
    expect(isSectionComplete("business", BASICS, "prospect")).toBe(true);
    expect(isSectionComplete("marketing", {}, "prospect")).toBe(true);
    expect(questionsForSection("marketing", "prospect").every((q) => !q.required)).toBe(true);
  });

  it("leaves self audits unchanged", () => {
    expect(requiredQuestionKeys()).toContain("biggest_marketing_challenge");
    expect(isSectionComplete("objectives", {})).toBe(false);
  });
});

describe("validateAuditReadiness by source", () => {
  it("accepts a prospect audit with only the basics, but rejects the same answers as a self audit", () => {
    expect(validateAuditReadiness("deep", BASICS, "prospect")).toEqual([]);
    expect(validateAuditReadiness("deep", BASICS, "self").length).toBeGreaterThan(0);
  });

  it("accepts Can't tell, and rejects a value that is not an option", () => {
    expect(validateAuditReadiness("deep", { ...BASICS, posting_frequency: "unknown", advertising_active: "unknown" }, "prospect")).toEqual([]);
    expect(validateAuditReadiness("deep", { ...BASICS, posting_frequency: "whenever" }, "prospect")).toHaveLength(1);
  });
});

describe("unknown answers", () => {
  it("treats empty and the Can't tell option as unknown", () => {
    for (const v of [undefined, null, "", "  ", "unknown", []]) expect(isUnknownAnswer(v)).toBe(true);
    for (const v of ["A few times a week", ["instagram"], true, 0]) expect(isUnknownAnswer(v)).toBe(false);
  });

  it("spells unknowns out for the AI and never calls them 'not provided'", () => {
    expect(observed("unknown")).toBe(UNDETERMINED);
    expect(observed(["instagram", "tiktok"], { instagram: "Instagram", tiktok: "TikTok" })).toBe("Instagram, TikTok");
    const text = buildProspectInput({
      brand: { name: "Acme", industry: "Interiors", country: "Nigeria", city: null, description: "Designs homes.", primary_product_service: null, website_url: null },
      responses: { posting_frequency: "unknown", channels: ["instagram"] },
      competitorNames: [],
      socialPlatforms: ["instagram"],
    });
    expect(text).toContain(`Posting rhythm the reviewer observed: ${UNDETERMINED}`);
    expect(text).toContain("Channels the reviewer saw the business using: Instagram");
    expect(text).toContain("Website listed: no");
    expect(text).not.toMatch(/not provided/i);
    expect(text).not.toMatch(/\bthe owner\b/i);
  });
});

describe("outside-in rules reach the AI only for prospect audits", () => {
  it("leaves self-audit instructions untouched", async () => {
    expect(withAuditSourceRules("Base")).toBe("Base");
    await runWithAuditSource("self", async () => expect(withAuditSourceRules("Base")).toBe("Base"));
  });

  it("appends the rules inside a prospect run", async () => {
    await runWithAuditSource("prospect", async () => {
      const out = withAuditSourceRules("Base");
      expect(out.startsWith("Base")).toBe(true);
      expect(out).toContain(OUTSIDE_IN_RULES);
    });
  });
});

describe("third-person limits for outside-in reports", () => {
  it("rewrites your/Your", () => {
    expect(toThirdPerson("No website was provided, so your website could not be assessed.")).toBe(
      "No website was provided, so their website could not be assessed."
    );
    expect(toThirdPerson("Your Instagram profile")).toBe("Their Instagram profile");
  });

  it("applies only when the source is prospect", () => {
    const rows = [{ evidence_status: "unavailable", content: "No website URL provided." }] as Parameters<typeof summarizeEvidenceLimits>[0];
    expect(summarizeEvidenceLimits(rows, 8, "deep", "prospect").join(" ")).not.toMatch(/\byour\b/i);
    expect(summarizeEvidenceLimits(rows, 8, "deep", "self").join(" ")).toMatch(/your/i);
  });
});
