import { describe, expect, it, vi } from "vitest";
import sharp from "sharp";

// logoImage.ts does `import "server-only"`, which throws outside Next's bundler.
vi.mock("server-only", () => ({}));
const { normalizeLogo, isLogoLargeEnough, MAX_LOGO_INPUT_BYTES } = await import("@/lib/brand/logoImage");

/** A coloured square badge centred on a white canvas (so there is a margin to trim). */
async function badge(color: { r: number; g: number; b: number }, size = 400, inner = 200, format: "png" | "jpeg" | "webp" = "png") {
  const base = sharp({ create: { width: size, height: size, channels: 3, background: { r: 255, g: 255, b: 255 } } });
  const square = await sharp({ create: { width: inner, height: inner, channels: 3, background: color } }).png().toBuffer();
  const img = base.composite([{ input: square, gravity: "center" }]);
  return format === "png" ? img.png().toBuffer() : format === "jpeg" ? img.jpeg().toBuffer() : img.webp().toBuffer();
}

describe("normalizeLogo", () => {
  it("trims the empty margin, outputs a PNG and finds the brand colour", async () => {
    const out = await normalizeLogo(await badge({ r: 225, g: 29, b: 72 }));
    expect(out).not.toBeNull();
    expect(out!.png.subarray(0, 4).toString("hex")).toBe("89504e47");
    // 200px badge on a 400px canvas: the white margin is gone.
    expect(out!.width).toBeLessThanOrEqual(210);
    expect(out!.accent).toMatch(/^#[0-9A-F]{6}$/);
    expect(out!.accent!.startsWith("#E")).toBe(true); // red-ish
  });

  it("accepts JPEG and WebP", async () => {
    for (const format of ["jpeg", "webp"] as const) {
      const out = await normalizeLogo(await badge({ r: 16, g: 185, b: 129 }, 400, 200, format));
      expect(out, format).not.toBeNull();
      expect(out!.accent, format).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it("scales a big logo down but never enlarges a small one", async () => {
    const big = await normalizeLogo(await sharp({ create: { width: 2000, height: 1000, channels: 3, background: { r: 37, g: 99, b: 235 } } }).png().toBuffer());
    expect(Math.max(big!.width, big!.height)).toBeLessThanOrEqual(600);
    const small = await normalizeLogo(await sharp({ create: { width: 80, height: 80, channels: 3, background: { r: 37, g: 99, b: 235 } } }).png().toBuffer());
    expect(small!.width).toBeLessThanOrEqual(80);
    expect(isLogoLargeEnough(small!)).toBe(false);
    expect(isLogoLargeEnough(big!)).toBe(true);
  });

  it("gives no colour for a black-and-white logo", async () => {
    const out = await normalizeLogo(await badge({ r: 0, g: 0, b: 0 }));
    expect(out).not.toBeNull();
    expect(out!.accent).toBeNull();
  });

  it("rejects SVG, HTML, PDF and garbage, whatever they claim to be", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>');
    expect(await normalizeLogo(svg)).toBeNull();
    expect(await normalizeLogo(Buffer.from("<html><body>hi</body></html>"))).toBeNull();
    expect(await normalizeLogo(Buffer.from("%PDF-1.4 fake"))).toBeNull();
    expect(await normalizeLogo(Buffer.from([1, 2, 3, 4]))).toBeNull();
    expect(await normalizeLogo(Buffer.alloc(0))).toBeNull();
  });

  it("rejects a file over the size limit and a truncated image", async () => {
    expect(await normalizeLogo(Buffer.alloc(MAX_LOGO_INPUT_BYTES + 1, 0x89))).toBeNull();
    const png = await badge({ r: 37, g: 99, b: 235 });
    expect(await normalizeLogo(png.subarray(0, 40))).toBeNull();
  });
});
