import type { ConfidenceLevel, DimensionKey, EvidenceSourceType, EvidenceStatus } from "@/types/database";

/**
 * Evidence rows built by the pipeline can carry extra bookkeeping (an
 * uploaded asset's id) that has no column in audit_evidence. Spreading such
 * a row straight into the insert made the database reject the WHOLE batch
 * (unknown column), and because the error went unchecked every audit with
 * an upload lost all of its evidence rows without any sign of it. This
 * keeps only real columns and moves the extra ids into `metadata`.
 */
export interface PipelineEvidenceRow {
  dimension: DimensionKey;
  source_type: EvidenceSourceType;
  source_reference: string | null;
  content: string | null;
  evidence_status: EvidenceStatus;
  confidence: ConfidenceLevel;
  asset_id?: string;
  covered_asset_ids?: string[];
  supports_dimensions?: DimensionKey[];
}

export function toEvidenceInsertRow(row: PipelineEvidenceRow, auditId: string) {
  const metadata: Record<string, unknown> = {};
  if (row.asset_id) metadata.asset_id = row.asset_id;
  if (row.covered_asset_ids && row.covered_asset_ids.length > 0) metadata.covered_asset_ids = row.covered_asset_ids;
  if (row.supports_dimensions && row.supports_dimensions.length > 0) metadata.supports_dimensions = row.supports_dimensions;
  return {
    audit_id: auditId,
    dimension: row.dimension,
    source_type: row.source_type,
    source_reference: row.source_reference,
    content: row.content,
    evidence_status: row.evidence_status,
    confidence: row.confidence,
    metadata,
  };
}
