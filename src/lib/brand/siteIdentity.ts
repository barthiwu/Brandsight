import "server-only";
import { guardedFetchBytes } from "./guardedFetch";
import { extractIdentityHints } from "./siteIdentityParse";
import { isLogoLargeEnough, normalizeLogo, type NormalizedLogo } from "./logoImage";

/**
 * Looks for a brand's logo and colour on its own website: the declared
 * theme colour and the page's touch icon. Everything here is best-effort;
 * a site that has neither, blocks us, or is slow simply gives back nothing
 * and the report keeps the default BrandSight look.
 */

const TOTAL_BUDGET_MS = 15_000;
const HTML_MAX_BYTES = 1_500_000;
const ICON_MAX_BYTES = 1_500_000;

export interface SiteIdentity {
  /** A logo that is large enough to print, or null. */
  logo: NormalizedLogo | null;
  accent: string | null;
  accentFrom: "logo" | "theme" | "icon" | null;
}

const EMPTY: SiteIdentity = { logo: null, accent: null, accentFrom: null };

function withScheme(url: string): string {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

export async function discoverSiteIdentity(websiteUrl: string): Promise<SiteIdentity> {
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  const start = withScheme(websiteUrl.trim());

  const page = await guardedFetchBytes(start, {
    accept: "text/html,application/xhtml+xml",
    maxBytes: HTML_MAX_BYTES,
  });
  if (!page.ok || !page.contentType.toLowerCase().includes("html")) return EMPTY;

  const hints = extractIdentityHints(page.bytes.toString("utf8"), page.finalUrl);

  let logo: NormalizedLogo | null = null;
  let smallIconAccent: string | null = null;

  for (const candidate of hints.icons) {
    if (logo || Date.now() > deadline) break;
    const file = await guardedFetchBytes(candidate.url, { accept: "image/png,image/jpeg,image/webp,image/*;q=0.5", maxBytes: ICON_MAX_BYTES });
    if (!file.ok) continue;
    const normalized = await normalizeLogo(file.bytes);
    if (!normalized) continue;
    if (isLogoLargeEnough(normalized)) {
      logo = normalized;
    } else if (!smallIconAccent) {
      // Too small to print as a logo, but its colour is still the brand's.
      smallIconAccent = normalized.accent;
    }
  }

  if (logo?.accent) return { logo, accent: logo.accent, accentFrom: "logo" };
  if (hints.themeColor) return { logo, accent: hints.themeColor, accentFrom: "theme" };
  if (smallIconAccent) return { logo, accent: smallIconAccent, accentFrom: "icon" };
  return { logo, accent: null, accentFrom: null };
}
