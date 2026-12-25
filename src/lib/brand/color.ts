/**
 * Pure colour helpers for brand identity (no Node or browser APIs, so they
 * can run anywhere and be unit tested directly).
 *
 * The report uses the audited company's colour as an ACCENT only. A brand
 * colour can be anything (a pale yellow, a near-black, a neon), so every
 * use goes through buildPalette(), which guarantees readable text and
 * readable text-on-fill whatever colour came in.
 */

export const DEFAULT_ACCENT = "#2563EB";
const INK = "#0B1220";
const WHITE = "#FFFFFF";

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface BrandPalette {
  /** Solid fill (cover band, badges). Never so pale that white or dark text on it is unreadable. */
  fill: string;
  /** Text colour on a white page (headings, links): contrast with white is at least 4.5. */
  text: string;
  /** Text colour to place ON `fill`: white or the dark ink, whichever reads better. */
  onFill: string;
  /** A very light tint of the fill, for soft backgrounds. */
  soft: string;
}

/** "#abc" or "#aabbcc" (any case, optional #) to "#AABBCC", or null if it is not a hex colour. */
export function normalizeHex(input: string | null | undefined): string | null {
  if (!input) return null;
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim());
  if (!m) return null;
  let hex = m[1];
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
  return `#${hex.toUpperCase()}`;
}

export function hexToRgb(hex: string): Rgb {
  const n = normalizeHex(hex) ?? DEFAULT_ACCENT;
  return { r: parseInt(n.slice(1, 3), 16), g: parseInt(n.slice(3, 5), 16), b: parseInt(n.slice(5, 7), 16) };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio between two colours, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Saturation (0-1) and lightness (0-1) of an RGB colour. */
export function saturationAndLightness({ r, g, b }: Rgb): { s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  return { s, l };
}

function mix(hex: string, towardHex: string, amount: number): string {
  const a = hexToRgb(hex);
  const b = hexToRgb(towardHex);
  return rgbToHex({
    r: a.r + (b.r - a.r) * amount,
    g: a.g + (b.g - a.g) * amount,
    b: a.b + (b.b - a.b) * amount,
  });
}

/** Darkens a colour in small steps until it has at least `minContrast` against white. */
function darkenForWhiteBackground(hex: string, minContrast: number): string {
  let current = hex;
  for (let i = 0; i < 40 && contrastRatio(current, WHITE) < minContrast; i += 1) {
    current = mix(current, "#000000", 0.07);
  }
  return current;
}

/**
 * Builds the palette the report uses from one accent colour. An invalid or
 * missing colour gives the BrandSight blue palette.
 *
 *  - Most colours are used as they are for solid fills (cover band, rules)
 *    and darkened just enough for text to be readable on white.
 *  - A very pale colour (yellow, light pink; under 2:1 against white) would
 *    be unreadable as text, so headings use the dark ink instead and the
 *    colour is kept for the bars and rules next to them.
 *  - Near-white colours would vanish against the white page, so they are
 *    darkened for fills too.
 */
export function buildPalette(accent: string | null | undefined): BrandPalette {
  const base = normalizeHex(accent) ?? DEFAULT_ACCENT;
  const contrastOnWhite = contrastRatio(base, WHITE);
  const text = contrastOnWhite < 2 ? INK : darkenForWhiteBackground(base, 4.5);
  const fill = contrastOnWhite < 1.25 ? darkenForWhiteBackground(base, 1.6) : base;
  const onFill = contrastRatio(WHITE, fill) >= 3 ? WHITE : INK;
  return { fill, text, onFill, soft: mix(fill, WHITE, 0.9) };
}

/**
 * Finds the most prominent "colourful" colour in an image sample. `data` is
 * raw 8-bit pixels (the caller shrinks the image to a small thumbnail
 * first), `channels` is 3 (RGB) or 4 (RGBA). Transparent, near-white,
 * near-black and grey pixels are ignored, because those are backgrounds
 * and lettering, not the brand colour. Returns null when nothing
 * colourful is there (a black-and-white logo, for example).
 */
export function dominantAccentFromPixels(data: Uint8Array, channels: 3 | 4): string | null {
  const buckets = new Map<number, { count: number; r: number; g: number; b: number; weight: number }>();
  let opaque = 0;

  for (let i = 0; i + channels <= data.length; i += channels) {
    const alpha = channels === 4 ? data[i + 3] : 255;
    if (alpha < 128) continue;
    opaque += 1;
    const rgb = { r: data[i], g: data[i + 1], b: data[i + 2] };
    const { s, l } = saturationAndLightness(rgb);
    if (l > 0.93 || l < 0.1 || s < 0.22) continue;

    const key = ((rgb.r >> 4) << 8) | ((rgb.g >> 4) << 4) | (rgb.b >> 4);
    const b = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0, weight: 0 };
    b.count += 1;
    b.r += rgb.r;
    b.g += rgb.g;
    b.b += rgb.b;
    // Vivid colours beat muted ones of the same area.
    b.weight += 0.5 + s;
    buckets.set(key, b);
  }

  if (opaque === 0 || buckets.size === 0) return null;

  let best: { count: number; r: number; g: number; b: number; weight: number } | null = null;
  for (const b of buckets.values()) {
    if (!best || b.weight > best.weight) best = b;
  }
  // Ignore a colour that is only a few stray pixels (anti-aliasing fringe).
  if (!best || best.count / opaque < 0.03) return null;

  return rgbToHex({ r: best.r / best.count, g: best.g / best.count, b: best.b / best.count });
}
