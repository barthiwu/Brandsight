import { describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { renderToBuffer } from "@react-pdf/renderer";

vi.mock("server-only", () => ({}));
const { AuditReportDocument } = await import("@/lib/pdf/AuditReportDocument");

const baseProps = {
  brandName: "Lagos Bakery & Co",
  auditType: "quick" as const,
  completedAt: "2026-12-25T10:00:00.000Z",
  overallScore: 64,
  overallConfidence: "medium" as const,
  executiveSummary: "A solid foundation with clear room to grow.",
  dimensions: [{ dimension_key: "positioning" as const, score: 70, confidence: "medium" as const, summary: "Clear offer." }],
  findings: [{ dimension_key: "positioning" as const, type: "strength" as const, title: "Clear offer", description: "Easy to understand." }],
  recommendations: [],
  actionPlan30Day: null,
};

async function logo() {
  const data = await sharp({ create: { width: 300, height: 120, channels: 4, background: { r: 225, g: 29, b: 72, alpha: 1 } } }).png().toBuffer();
  return { data, width: 300, height: 120 };
}

async function render(extra: Record<string, unknown>) {
  const buffer = await renderToBuffer(AuditReportDocument({ ...baseProps, ...extra }));
  return buffer;
}

describe("branded PDF", () => {
  it("renders with the company's logo and colour", async () => {
    const buffer = await render({ accentColor: "#E11D48", logo: await logo() });
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
    expect(buffer.length).toBeGreaterThan(2000);
  });

  it("renders the default cover when there is no logo or colour", async () => {
    const buffer = await render({});
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("does not break on an invalid colour or a pale one", async () => {
    for (const accentColor of ["not-a-colour", "#FFEB3B", "#000000"]) {
      const buffer = await render({ accentColor });
      expect(buffer.subarray(0, 5).toString(), accentColor).toBe("%PDF-");
    }
  });

  it("branded output differs from the default one", async () => {
    const plain = await render({});
    const branded = await render({ accentColor: "#E11D48", logo: await logo() });
    expect(branded.length).not.toBe(plain.length);
  });
});
