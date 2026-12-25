import * as cheerio from "cheerio";
import { hexToRgb, normalizeHex, saturationAndLightness } from "./color";

/**
 * Reads brand hints out of a home page's HTML: the declared theme colour
 * and the candidate icon files. Pure (no network), so it is unit tested
 * directly.
 */

export interface IconCandidate {
  url: string;
  /** 0 = apple-touch-icon (best), 1 = a normal icon link, 2 = a well-known default path. */
  rank: number;
  /** Declared size in pixels (largest side), 0 when not declared. */
  size: number;
}

export interface IdentityHints {
  themeColor: string | null;
  icons: IconCandidate[];
}

const MAX_CANDIDATES = 4;
// The PDF library cannot draw these, and an SVG can carry scripts.
const UNSUPPORTED_ICON = /\.(svg|ico|gif|avif)(\?|#|$)/i;

export function extractIdentityHints(html: string, baseUrl: string): IdentityHints {
  const $ = cheerio.load(html);

  let themeColor: string | null = null;
  $('meta[name="theme-color"]').each((_i, el) => {
    if (themeColor) return;
    const hex = normalizeHex($(el).attr("content"));
    if (!hex) return;
    // White, black and greys are "no colour"; they would make a dull report.
    if (saturationAndLightness(hexToRgb(hex)).s < 0.12) return;
    themeColor = hex;
  });

  const found = new Map<string, IconCandidate>();
  $("link[rel][href]").each((_i, el) => {
    const rels = ($(el).attr("rel") ?? "").toLowerCase().split(/\s+/);
    const isApple = rels.includes("apple-touch-icon") || rels.includes("apple-touch-icon-precomposed");
    const isIcon = rels.includes("icon") || rels.includes("shortcut");
    if (!isApple && !isIcon) return;

    const type = ($(el).attr("type") ?? "").toLowerCase();
    if (type.includes("svg") || type.includes("icon") || type.includes("gif")) return;

    let url: URL;
    try {
      url = new URL($(el).attr("href") ?? "", baseUrl);
    } catch {
      return;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return;
    if (UNSUPPORTED_ICON.test(url.pathname + url.search)) return;

    const sizes = ($(el).attr("sizes") ?? "").match(/\d+/g)?.map(Number) ?? [];
    const size = sizes.length > 0 ? Math.max(...sizes) : 0;
    const candidate: IconCandidate = { url: url.toString(), rank: isApple ? 0 : 1, size };
    const existing = found.get(candidate.url);
    if (!existing || candidate.rank < existing.rank || candidate.size > existing.size) found.set(candidate.url, candidate);
  });

  try {
    const origin = new URL(baseUrl).origin;
    for (const path of ["/apple-touch-icon.png", "/apple-touch-icon-precomposed.png"]) {
      const url = `${origin}${path}`;
      if (!found.has(url)) found.set(url, { url, rank: 2, size: 0 });
    }
  } catch {
    // baseUrl was not a valid URL; no default paths.
  }

  const icons = [...found.values()]
    .sort((a, b) => a.rank - b.rank || b.size - a.size)
    .slice(0, MAX_CANDIDATES);

  return { themeColor, icons };
}
