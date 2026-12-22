import { describe, it, expect } from "vitest";
import { reportFilename, reportContentDisposition, sanitizeBrandForFilename } from "@/lib/pdf/reportFilename";

describe("reportFilename", () => {
  it("names the file after the brand", () => {
    expect(reportFilename("Blitz Designs and Interiors")).toBe("Blitz Designs and Interiors - BrandSight Audit.pdf");
  });

  it("falls back when the name is missing or empty", () => {
    expect(reportFilename(null)).toBe("Brand - BrandSight Audit.pdf");
    expect(reportFilename(undefined)).toBe("Brand - BrandSight Audit.pdf");
    expect(reportFilename("   ")).toBe("Brand - BrandSight Audit.pdf");
    expect(reportFilename("////")).toBe("Brand - BrandSight Audit.pdf");
  });
});

describe("sanitizeBrandForFilename", () => {
  it("removes characters that are illegal in filenames", () => {
    expect(sanitizeBrandForFilename('A/B\\C:D*E?F"G<H>I|J')).toBe("A B C D E F G H I J");
  });

  it("collapses whitespace and strips leading/trailing dots", () => {
    expect(sanitizeBrandForFilename("  Acme    Co.  ")).toBe("Acme Co");
    expect(sanitizeBrandForFilename("..hidden")).toBe("hidden");
    expect(sanitizeBrandForFilename("..")).toBe("Brand");
  });

  it("caps very long names", () => {
    expect(sanitizeBrandForFilename("x".repeat(500)).length).toBe(80);
  });

  it("keeps accents and non-Latin text (handled by filename*)", () => {
    expect(sanitizeBrandForFilename("Café Dör")).toBe("Café Dör");
  });
});

describe("reportContentDisposition", () => {
  it("never lets a brand name inject header lines or break out of the quotes", () => {
    const header = reportContentDisposition('Evil"\r\nSet-Cookie: x=1; ');
    expect(header).not.toMatch(/[\r\n]/);
    expect(header.match(/"/g)?.length).toBe(2); // only the wrapping quotes
    expect(header.startsWith("attachment; filename=\"")).toBe(true);
  });

  it("gives an ASCII fallback plus a percent-encoded UTF-8 filename*", () => {
    const header = reportContentDisposition("Café Dör");
    expect(header).toContain('filename="Cafe Dor - BrandSight Audit.pdf"');
    expect(header).toContain("filename*=UTF-8''Caf%C3%A9%20D%C3%B6r%20-%20BrandSight%20Audit.pdf");
  });

  it("escapes apostrophes and parentheses in filename* per RFC 5987", () => {
    const header = reportContentDisposition("Joe's (Best) Shop");
    expect(header).toContain("Joe%27s%20%28Best%29%20Shop");
  });

  it("plain ASCII brand names produce a normal readable header", () => {
    expect(reportContentDisposition("Blitz Designs and Interiors")).toBe(
      "attachment; filename=\"Blitz Designs and Interiors - BrandSight Audit.pdf\"; filename*=UTF-8''Blitz%20Designs%20and%20Interiors%20-%20BrandSight%20Audit.pdf"
    );
  });
});
