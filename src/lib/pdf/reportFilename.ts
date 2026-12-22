/**
 * Download filename for an audit report PDF, built from the audited brand's
 * name — e.g. "Blitz Designs and Interiors - BrandSight Audit.pdf".
 *
 * The brand name is user-supplied text that ends up in an HTTP response
 * header, so it is sanitized hard: control characters (including CR/LF,
 * which would allow header injection) are removed, characters that are
 * illegal or awkward in filenames on Windows/macOS/Linux are dropped, and
 * the length is capped. Non-ASCII names (e.g. "Café Dör") are supported via
 * the RFC 5987 `filename*` parameter, with a plain-ASCII `filename`
 * fallback for old clients.
 */

const MAX_BRAND_LENGTH = 80;
const FALLBACK_BRAND = "Brand";
const SUFFIX = " - BrandSight Audit.pdf";

export function sanitizeBrandForFilename(brandName: string | null | undefined): string {
  const cleaned = (brandName ?? "")
    // control chars (C0, DEL, C1) and Unicode line/paragraph separators
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ")
    // characters illegal or problematic in filenames, plus header-significant quotes/semicolons
    .replace(/[\\/:*?"<>|;%]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    // no leading/trailing dots (hidden files, "..", Windows trailing-dot rule)
    .replace(/^\.+|\.+$/g, "")
    .trim();

  const limited = cleaned.slice(0, MAX_BRAND_LENGTH).trim();
  return limited.length > 0 ? limited : FALLBACK_BRAND;
}

export function reportFilename(brandName: string | null | undefined): string {
  return `${sanitizeBrandForFilename(brandName)}${SUFFIX}`;
}

function toAsciiFallback(filename: string): string {
  const ascii = filename
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // strip combining accents: "é" -> "e"
    .replace(/[^\x20-\x7e]/g, "_"); // anything still non-ASCII
  return ascii.replace(/"/g, "'");
}

function encodeRfc5987(value: string): string {
  return encodeURIComponent(value).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** Full Content-Disposition header value for the report download. */
export function reportContentDisposition(brandName: string | null | undefined): string {
  const filename = reportFilename(brandName);
  return `attachment; filename="${toAsciiFallback(filename)}"; filename*=UTF-8''${encodeRfc5987(filename)}`;
}
