import type { AuditType, DimensionKey } from "@/types/database";
import { ALL_DIMENSION_KEYS, DIMENSION_LABELS } from "./dimensions";

/**
 * Evidence coverage: which dimensions have real, independently observed
 * evidence behind them. A score for a dimension that rests only on what
 * the owner typed is an opinion of the owner's own answers, not an
 * assessment, so Deep audits leave such a dimension unscored (N/A)
 * instead of letting the model fill the gap with a plausible number.
 *
 * Positioning and Audience are the exception: they are about what the
 * owner intends and knows (their offer, their ideal customer), so the
 * owner's own answers are the evidence there.
 */

/** Dimensions that need observed evidence in a Deep audit. */
export const EVIDENCE_REQUIRED: DimensionKey[] = ["messaging", "content", "social", "visual", "digital", "competition"];

export interface CoverageRow {
  dimension: DimensionKey;
  evidence_status: string;
  /** Other dimensions this observed row genuinely informs. */
  supports_dimensions?: DimensionKey[] | null;
}

/** Dimensions backed by at least one observed evidence row, directly or through `supports_dimensions`. */
export function dimensionsWithObservedEvidence(rows: CoverageRow[]): Set<DimensionKey> {
  const covered = new Set<DimensionKey>();
  for (const row of rows) {
    if (row.evidence_status !== "observed") continue;
    covered.add(row.dimension);
    for (const extra of row.supports_dimensions ?? []) covered.add(extra);
  }
  return covered;
}

/** Dimensions that must NOT be scored because nothing was observed for them. Quick audits are owner-reported by design and are never restricted. */
export function dimensionsToLeaveUnscored(rows: CoverageRow[], auditType: AuditType): DimensionKey[] {
  if (auditType !== "deep") return [];
  const covered = dimensionsWithObservedEvidence(rows);
  return EVIDENCE_REQUIRED.filter((key) => !covered.has(key));
}

/** What to add to bring an unscored dimension into the audit. Plain words, shown in the report. */
export const NOT_SCORED_REASON: Record<DimensionKey, string> = {
  positioning: "Not enough information was provided to assess this.",
  audience: "Not enough information was provided to assess this.",
  messaging:
    "Not scored: no actual copy was seen (no readable website, profile bio or screenshot text). Add a website or screenshots of your profile and posts to include this.",
  content:
    "Not scored: no posts, graphics or videos were seen. Upload screenshots of your feed, post graphics or a video to include this.",
  social:
    "Not scored: your social profiles could not be read directly and no screenshots were uploaded. Upload screenshots of your profile and feed to include this.",
  visual:
    "Not scored: no brand or marketing visuals were seen (an invoice or similar paperwork does not count). Upload your logo, graphics or feed screenshots to include this.",
  digital: "Not scored: no readable website was available. Add a website address that loads normally to include this.",
  competition:
    "Not scored: no competitor could actually be looked at. Upload up to 4 screenshots of a competitor's social pages, or give a website we can read, to include this.",
};

/** Overall-confidence ceiling from how much of the audit could be scored (Deep audits only). */
export function confidenceCeilingForCoverage(scoredDimensions: number): "high" | "medium" | "low" {
  if (scoredDimensions < 5) return "low";
  if (scoredDimensions < 7) return "medium";
  return "high";
}

export function coverageSummary(scoredKeys: DimensionKey[]): { scored: number; total: number; unscored: DimensionKey[]; unscoredLabels: string[] } {
  const unscored = ALL_DIMENSION_KEYS.filter((k) => !scoredKeys.includes(k));
  return { scored: scoredKeys.length, total: ALL_DIMENSION_KEYS.length, unscored, unscoredLabels: unscored.map((k) => DIMENSION_LABELS[k]) };
}
