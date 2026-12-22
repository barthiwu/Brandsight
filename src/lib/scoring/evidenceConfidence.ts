import type { ConfidenceLevel, DimensionKey } from "@/types/database";

/**
 * Confidence for a Deep audit dimension, worked out from the evidence rows
 * themselves instead of from counts the model reports about its own work
 * (which let "High" appear next to text saying the evidence was thin).
 *
 * Each OBSERVED row counts toward a dimension: fully when it is about that
 * dimension, half when it only informs it (`supports_dimensions`), scaled by
 * the row's own confidence. More, stronger, direct evidence means higher
 * confidence. Competition is capped at "medium": competitors are only ever
 * seen through a few snapshots, never as thoroughly as the business itself.
 */

export interface ConfidenceRow {
  dimension: DimensionKey;
  evidence_status: string;
  confidence: ConfidenceLevel | string | null;
  supports_dimensions?: DimensionKey[] | null;
}

const ROW_WEIGHT: Record<string, number> = { high: 1, medium: 0.7, low: 0.4 };

/** Points needed for each level. */
export const HIGH_CONFIDENCE_POINTS = 6;
export const MEDIUM_CONFIDENCE_POINTS = 1.5;

export function evidencePoints(dimension: DimensionKey, rows: ConfidenceRow[]): number {
  let points = 0;
  for (const row of rows) {
    if (row.evidence_status !== "observed") continue;
    const weight = ROW_WEIGHT[String(row.confidence)] ?? ROW_WEIGHT.medium;
    if (row.dimension === dimension) points += weight;
    else if ((row.supports_dimensions ?? []).includes(dimension)) points += weight * 0.5;
  }
  return points;
}

export function confidenceFromEvidence(dimension: DimensionKey, rows: ConfidenceRow[]): ConfidenceLevel {
  const points = evidencePoints(dimension, rows);
  let level: ConfidenceLevel = points >= HIGH_CONFIDENCE_POINTS ? "high" : points >= MEDIUM_CONFIDENCE_POINTS ? "medium" : "low";
  if (dimension === "competition" && level === "high") level = "medium";
  return level;
}
