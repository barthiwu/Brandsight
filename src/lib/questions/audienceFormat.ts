// Pure helpers for the audience step's picked (not typed) fields: customer
// age range, gender skew and locations. Stored values stay plain
// strings / string arrays so they remain compatible with answers saved
// before these pickers existed and with the brand_audience text columns.

export const AGE_MIN = 16;
export const AGE_MAX = 70;

export interface AgeRange {
  min: number;
  /** null means "no upper limit" (stored as "25+"). */
  max: number | null;
}

export function formatAgeRange(range: AgeRange): string {
  return range.max === null ? `${range.min}+` : `${range.min}-${range.max}`;
}

/**
 * Parses "25-45", "25–45", "25 to 45" or "25+". Returns null for anything
 * else, including free text typed before the pickers existed and ranges
 * that run backwards.
 */
export function parseAgeRange(value: unknown): AgeRange | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  const open = text.match(/^(\d{1,3})\s*\+$/);
  if (open) {
    const min = Number(open[1]);
    return min >= AGE_MIN && min <= AGE_MAX ? { min, max: null } : null;
  }
  const closed = text.match(/^(\d{1,3})\s*(?:-|–|—|to)\s*(\d{1,3})$/i);
  if (closed) {
    const min = Number(closed[1]);
    const max = Number(closed[2]);
    if (min >= AGE_MIN && max <= AGE_MAX && min <= max) return { min, max };
  }
  return null;
}

/** Inclusive list of whole ages, for the dropdowns. */
export function ageOptions(from: number = AGE_MIN, to: number = AGE_MAX): number[] {
  const out: number[] = [];
  for (let n = from; n <= to; n += 1) out.push(n);
  return out;
}

/**
 * Locations are stored as string[]. Older answers (and the brand profile's
 * text column) hold a comma-separated string, so accept both.
 */
export function parseLocationList(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const name = item.trim();
    if (name !== "" && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      out.push(name);
    }
  }
  return out;
}

export function formatLocationList(list: string[]): string {
  return list.join(", ");
}

/**
 * One-line, human-readable form of an audience demographic answer for the
 * AI prompt. `labels` maps stored keys (e.g. "mostly_women") to display
 * text; unknown values (legacy free text) pass through unchanged.
 */
export function describeDemographic(value: unknown, labels?: Record<string, string>): string | null {
  const list = Array.isArray(value) ? parseLocationList(value) : null;
  if (list) return list.length > 0 ? formatLocationList(list) : null;
  if (typeof value !== "string" || value.trim() === "") return null;
  const text = value.trim();
  return labels?.[text] ?? text;
}
