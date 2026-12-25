import { describe, expect, it } from "vitest";
import {
  DEFAULT_ACCENT,
  buildPalette,
  contrastRatio,
  dominantAccentFromPixels,
  normalizeHex,
  relativeLuminance,
} from "@/lib/brand/color";

function pixels(parts: { rgba: [number, number, number, number]; count: number }[]): Uint8Array {
  const out: number[] = [];
  for (const p of parts) for (let i = 0; i < p.count; i += 1) out.push(...p.rgba);
  return Uint8Array.from(out);
}

describe("normalizeHex", () => {
  it("accepts 3 and 6 digit hex in any case, with or without #", () => {
    expect(normalizeHex("#abc")).toBe("#AABBCC");
    expect(normalizeHex("e11d48")).toBe("#E11D48");
    expect(normalizeHex("  #2563eb ")).toBe("#2563EB");
  });
  it("rejects anything else", () => {
    for (const bad of ["", null, undefined, "red", "#12", "#12345", "#gggggg", "rgb(1,2,3)", "#1234567"]) {
      expect(normalizeHex(bad as string | null | undefined)).toBeNull();
    }
  });
});

describe("contrast", () => {
  it("matches the WCAG extremes", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
    expect(relativeLuminance("#FFFFFF")).toBeCloseTo(1, 5);
  });
});

describe("buildPalette", () => {
  it("uses BrandSight blue when there is no usable colour", () => {
    expect(buildPalette(null).fill).toBe(DEFAULT_ACCENT);
    expect(buildPalette("not a colour").fill).toBe(DEFAULT_ACCENT);
  });

  it("keeps a good brand colour as the fill", () => {
    expect(buildPalette("#E11D48").fill).toBe("#E11D48");
  });

  it.each(["#FFEB3B", "#FFFFFF", "#F8E71C", "#BFFF00", "#FDE68A", "#000000", "#0B1220", "#2563EB", "#FF00FF"])(
    "always gives readable text and readable text-on-fill for %s",
    (hex) => {
      const p = buildPalette(hex);
      expect(contrastRatio(p.text, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.onFill, p.fill)).toBeGreaterThanOrEqual(3);
    }
  );

  it("keeps a bright but pale brand colour (yellow) for fills and uses dark ink for text", () => {
    const p = buildPalette("#FFD60A");
    expect(p.fill).toBe("#FFD60A");
    expect(p.text).toBe("#0B1220");
    expect(p.onFill).toBe("#0B1220");
  });

  it("darkens a near-white colour so it does not vanish on the white page", () => {
    for (const hex of ["#FFFFFF", "#FFF9C4", "#FAFAFA"]) {
      expect(contrastRatio(buildPalette(hex).fill, "#FFFFFF"), hex).toBeGreaterThanOrEqual(1.6);
    }
  });

  it("keeps the brand hue for text when it can be darkened (orange stays orange)", () => {
    const p = buildPalette("#F97316");
    expect(p.text).not.toBe("#0B1220");
    expect(contrastRatio(p.text, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
  });
});

describe("dominantAccentFromPixels", () => {
  it("picks the brand colour and ignores a white background and white lettering", () => {
    const data = pixels([
      { rgba: [255, 255, 255, 255], count: 700 },
      { rgba: [37, 99, 235, 255], count: 250 },
      { rgba: [20, 20, 20, 255], count: 50 },
    ]);
    expect(dominantAccentFromPixels(data, 4)).toBe("#2563EB");
  });

  it("ignores transparent pixels", () => {
    const data = pixels([
      { rgba: [255, 0, 0, 0], count: 900 },
      { rgba: [16, 185, 129, 255], count: 100 },
    ]);
    expect(dominantAccentFromPixels(data, 4)).toBe("#10B981");
  });

  it("returns null for a black-and-white or grey logo", () => {
    const data = pixels([
      { rgba: [255, 255, 255, 255], count: 600 },
      { rgba: [0, 0, 0, 255], count: 300 },
      { rgba: [128, 128, 128, 255], count: 100 },
    ]);
    expect(dominantAccentFromPixels(data, 4)).toBeNull();
  });

  it("ignores a colour that is only a stray fringe", () => {
    const data = pixels([
      { rgba: [255, 255, 255, 255], count: 990 },
      { rgba: [255, 0, 0, 255], count: 10 },
    ]);
    expect(dominantAccentFromPixels(data, 4)).toBeNull();
  });

  it("handles RGB (no alpha) data and empty input", () => {
    expect(dominantAccentFromPixels(Uint8Array.from([225, 29, 72, 225, 29, 72]), 3)).toBe("#E11D48");
    expect(dominantAccentFromPixels(new Uint8Array(), 4)).toBeNull();
  });
});
