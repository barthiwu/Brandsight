/**
 * "What this audit could not see": the evidence rows the pipeline marked
 * unavailable, turned into short plain sentences for the report. Listing
 * them is what keeps an N/A or a cautious score honest, because the reader
 * can see exactly what was missing and what to add.
 */

export interface EvidenceLimitRow {
  evidence_status: string;
  content: string | null;
}

const MAX_LENGTH = 400;

function tidy(content: string): string {
  if (/does not authenticate against social platform APIs/i.test(content)) {
    return "Your social posts, consistency and engagement could not be observed: the platforms block automated reading and no screenshots were uploaded.";
  }
  if (/^No website URL provided/i.test(content)) {
    return "No website was provided, so your website could not be assessed.";
  }
  if (/^No competitors provided/i.test(content)) {
    return "No competitors were provided, so there was nothing to compare against.";
  }
  if (/^No social profiles provided/i.test(content)) {
    return "No social profiles were provided.";
  }
  const oneLine = content.replace(/\s+/g, " ").trim();
  // "Public profile of <who> on <Platform> @handle could not be read: ..." -> one short line.
  const profile = oneLine.match(/^Public profile of (.+?) on ([A-Za-z]+(?: @[\w.-]+)?) could not be read/);
  if (profile) {
    const tail = "could not be read directly: the platform blocks automated visitors. Upload screenshots of it to include it.";
    if (profile[1] === "the business") return `Your ${profile[2]} profile ${tail}`;
    const competitor = profile[1].replace(/^competitor\s+/i, "").replace(/^["\u201c]|["\u201d]$/g, "");
    return `The ${profile[2]} profile of competitor ${competitor} ${tail}`;
  }
  if (oneLine.length <= MAX_LENGTH) return oneLine;
  // Cut at a sentence boundary so the actionable part is never sliced mid-word.
  const cut = oneLine.slice(0, MAX_LENGTH - 1);
  const lastStop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("; "));
  return lastStop > 120 ? cut.slice(0, lastStop + 1) : `${cut.trimEnd()}…`;
}

export const QUICK_AUDIT_LIMIT =
  "This is a Quick audit: it is based on your own answers only. Your website, social profiles and any screenshots, graphics or videos are read and analysed in a Deep audit.";

/** For an outside-in review, which is not written to the business: "your website" becomes "their website". */
export function toThirdPerson(line: string): string {
  return line.replace(/\bYour\b/g, "Their").replace(/\byour\b/g, "their");
}

export function summarizeEvidenceLimits(
  rows: EvidenceLimitRow[],
  max = 8,
  auditType: "quick" | "deep" = "deep",
  source: "self" | "prospect" = "self"
): string[] {
  const lines = summarizeEvidenceLimitsForSelf(rows, max, auditType);
  return source === "prospect" ? lines.map(toThirdPerson) : lines;
}

function summarizeEvidenceLimitsForSelf(rows: EvidenceLimitRow[], max: number, auditType: "quick" | "deep"): string[] {
  // A Quick audit never reads or accepts anything, so listing individual
  // "could not be read" rows would misdescribe it.
  if (auditType === "quick") return [QUICK_AUDIT_LIMIT];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const row of rows) {
    if (row.evidence_status !== "unavailable" || !row.content) continue;
    const text = tidy(row.content);
    if (seen.has(text)) continue;
    seen.add(text);
    out.push(text);
    if (out.length >= max) break;
  }
  return out;
}

/** "Based on 6 of 8 dimensions" and the names of the rest, or null when everything was scored. */
export function describeCoverage(dimensions: { dimension_key: string; score: number | null }[], labels: Record<string, string>, allKeys: string[]): { line: string; unscored: string[] } | null {
  const scoredKeys = new Set(dimensions.filter((d) => d.score != null).map((d) => d.dimension_key));
  const unscored = allKeys.filter((k) => !scoredKeys.has(k)).map((k) => labels[k] ?? k);
  if (unscored.length === 0 || scoredKeys.size === 0) return null;
  return { line: `Based on ${scoredKeys.size} of ${allKeys.length} dimensions`, unscored };
}
