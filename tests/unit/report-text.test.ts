import { describe, expect, it } from "vitest";
import { capitalizeFirst, formatReportDate } from "@/lib/report/text";

describe("report text helpers", () => {
  it("capitalises a lowercase title", () => {
    expect(capitalizeFirst("no website was listed")).toBe("No website was listed");
    expect(capitalizeFirst("  already Fine")).toBe("Already Fine");
    expect(capitalizeFirst("")).toBe("");
  });

  it("formats dates as 25 Dec 2026, not the US 12/25/2026", () => {
    expect(formatReportDate("2026-12-25T10:00:00Z")).toBe("25 Dec 2026");
  });
});
