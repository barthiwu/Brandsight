import { describe, expect, it } from "vitest";
import { brandInitials, fitInside, pngSize } from "@/lib/pdf/logoLayout";

// A real 3x2 pixel PNG header, built by hand: signature + IHDR width/height.
function fakePng(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

describe("pngSize", () => {
  it("reads the dimensions from a PNG header", () => {
    expect(pngSize(fakePng(300, 120))).toEqual({ width: 300, height: 120 });
  });
  it("returns null for non-PNG, truncated or zero-size data", () => {
    expect(pngSize(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(pngSize(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).toBeNull();
    expect(pngSize(fakePng(0, 10))).toBeNull();
  });
});

describe("fitInside", () => {
  it("keeps the aspect ratio inside the box", () => {
    expect(fitInside(400, 100, 200, 96)).toEqual({ width: 200, height: 50 });
    expect(fitInside(100, 400, 200, 96)).toEqual({ width: 24, height: 96 });
  });
  it("falls back to the box for a degenerate size", () => {
    expect(fitInside(0, 0, 200, 96)).toEqual({ width: 200, height: 96 });
  });
});

describe("brandInitials", () => {
  it("uses the first letters of the first two words", () => {
    expect(brandInitials("Blitz Designs & Interiors")).toBe("BD");
    expect(brandInitials("  lagos   bakery ")).toBe("LB");
  });
  it("uses two letters of a single word", () => {
    expect(brandInitials("Zara")).toBe("ZA");
  });
  it("strips accents and falls back to B for names with no Latin letters", () => {
    expect(brandInitials("Ünï Café")).toBe("UC");
    expect(brandInitials("株式会社")).toBe("B");
    expect(brandInitials("")).toBe("B");
  });
});
