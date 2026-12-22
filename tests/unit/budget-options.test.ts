import { describe, expect, it } from "vitest";
import { BUDGET_RANGE_OPTIONS } from "@/lib/questions/config";
import { validateAuditReadiness } from "@/lib/questions/validate";

describe("BUDGET_RANGE_OPTIONS", () => {
  it("has unique values", () => {
    const values = BUDGET_RANGE_OPTIONS.map((o) => o.value);
    expect(new Set(values).size).toBe(values.length);
  });

  it("keeps the original USD keys so previously saved budgets stay valid", () => {
    const values = BUDGET_RANGE_OPTIONS.map((o) => o.value);
    for (const legacy of ["none", "under_500", "500_2000", "2000_10000", "over_10000", "undisclosed"]) {
      expect(values).toContain(legacy);
    }
  });

  it("offers Naira, Dollar, Euro and Pound ranges", () => {
    const groups = new Set(BUDGET_RANGE_OPTIONS.map((o) => o.group).filter(Boolean));
    expect(groups).toEqual(new Set(["Nigerian Naira (₦)", "US Dollar ($)", "Euro (€)", "British Pound (£)"]));
  });

  it("shows each currency's own symbol in its labels", () => {
    const symbolFor: Record<string, string> = {
      "Nigerian Naira (₦)": "₦",
      "US Dollar ($)": "$",
      "Euro (€)": "€",
      "British Pound (£)": "£",
    };
    for (const opt of BUDGET_RANGE_OPTIONS) {
      if (opt.group) expect(opt.label).toContain(symbolFor[opt.group]);
    }
  });

  it("accepts every option as a valid answer to the wizard question", () => {
    const budgetIssues = (value: string) =>
      validateAuditReadiness("deep", { marketing_budget_range: value }).filter(
        (i) => i.question_key === "marketing_budget_range"
      );
    for (const opt of BUDGET_RANGE_OPTIONS) {
      expect(budgetIssues(opt.value)).toEqual([]);
    }
    expect(budgetIssues("ngn_nonsense")).toHaveLength(1);
  });
});
