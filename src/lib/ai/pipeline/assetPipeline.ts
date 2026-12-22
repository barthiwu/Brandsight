import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Tables, DimensionKey, EvidenceSourceType, EvidenceStatus, ConfidenceLevel } from "@/types/database";
import {
  analyzeImageAsset,
  analyzeDocumentAsset,
  analyzeSocialScreenshot,
  analyzeGraphicAsset,
  analyzeVideoFrames,
  analyzeCompetitorScreenshots,
} from "./assetAnalysis";
import {
  formatImageAnalysisForEvidence,
  formatDocumentAnalysisForEvidence,
  formatSocialScreenshotForEvidence,
  formatGraphicForEvidence,
  formatVideoForEvidence,
  formatCompetitorProfileForEvidence,
  isBusinessDocumentRole,
} from "./assetAnalysisSchemas";
import { matchesDeclaredMimeType } from "@/lib/validation/fileSignature";
import {
  dimensionForKind,
  formatTimestamp,
  parseAssetType,
  parseFrameFileName,
  planAnalysisUnits,
  type AssetKind,
} from "@/lib/assets/assetKinds";

const STORAGE_BUCKET = process.env.STORAGE_BUCKET_NAME ?? "brand-assets";
const IMAGE_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export interface AssetEvidenceRow {
  dimension: DimensionKey;
  source_type: EvidenceSourceType;
  source_reference: string | null;
  content: string | null;
  evidence_status: EvidenceStatus;
  confidence: ConfidenceLevel;
  /**
   * The asset's own id — used (not source_reference/file_name) as the
   * join key back to ctx.assets in runPipeline.ts/context.ts. file_name
   * has no uniqueness constraint (requestAssetUploadAction stores the
   * user's literal original name; re-uploading a same-named file is a
   * perfectly normal thing for a user to do), so keying the lookup by
   * name let two same-named assets collide into a single Map entry — one
   * asset's real, already-paid-for vision analysis silently discarded
   * and replaced by the other's, both ending up described identically
   * in the Stage 3 prompt. asset.id is the actual unique identifier on
   * both sides of this join.
   */
  asset_id: string;
  /**
   * For a video: ids of the video's OTHER frames, which this one row's
   * analysis already covers (all frames are analysed together as one unit).
   */
  covered_asset_ids?: string[];
  /** Which kind of upload this evidence came from (competitor evidence is routed to the competitor section of the prompt). */
  kind: AssetKind;
  /** Other dimensions this observed evidence genuinely informs (used for evidence coverage). */
  supports_dimensions?: DimensionKey[];
  /** For a screenshot of one listed social account: that account's id (matches it against a profile that could not be read directly). */
  profile_id?: string | null;
}

/** Dimensions, besides its own, that an observed upload of this kind genuinely informs. */
export function supportsForKind(kind: AssetKind): DimensionKey[] {
  switch (kind) {
    case "social_screenshot":
      return ["content", "messaging", "visual"];
    case "graphic":
      return ["messaging", "content"];
    case "video_frame":
      return ["visual"];
    default:
      return [];
  }
}

type AdminClient = ReturnType<typeof createAdminClient>;
type Asset = Tables<"audit_assets">;

async function downloadAsset(supabase: AdminClient, asset: Asset): Promise<{ bytes: Uint8Array; base64Data: string }> {
  const { data: blob, error: downloadError } = await supabase.storage.from(STORAGE_BUCKET).download(asset.storage_path);
  if (downloadError || !blob) {
    throw new Error(downloadError?.message ?? "Storage download returned no data.");
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { bytes, base64Data: Buffer.from(bytes).toString("base64") };
}

function unavailableRow(asset: Asset, kind: AssetKind, content: string): AssetEvidenceRow {
  return {
    dimension: dimensionForKind(kind),
    source_type: "uploaded_asset",
    source_reference: asset.file_name,
    asset_id: asset.id,
    kind,
    evidence_status: "unavailable",
    confidence: "low",
    content,
  };
}

async function markStatus(supabase: AdminClient, assetId: string, status: "analyzed" | "failed" | "skipped") {
  await supabase.from("audit_assets").update({ analysis_status: status }).eq("id", assetId);
}

/** One image or PDF: brand asset, social screenshot or graphic. */
async function analyzeSingleAsset(
  supabase: AdminClient,
  asset: Asset,
  kind: AssetKind,
  /** e.g. "Instagram @blitzdesigns" for a screenshot tied to one listed account. */
  profileLabel: string | null = null,
  profileId: string | null = null
): Promise<AssetEvidenceRow> {
  const { bytes, base64Data } = await downloadAsset(supabase, asset);

  // Security fix: mime_type is whatever Content-Type the browser (or
  // an attacker scripting the upload directly) declared when PUTting
  // to the signed Storage URL — never checked against the file's
  // actual bytes until now. Forwarding a mismatched file to OpenAI
  // mislabeled as something it isn't (e.g. an SVG/HTML/arbitrary
  // binary declared as image/png) is exactly the gap this closes:
  // check the real content now that the bytes are in hand, before
  // branching on the declared type below.
  if (!matchesDeclaredMimeType(bytes, asset.mime_type)) {
    await markStatus(supabase, asset.id, "failed");
    return unavailableRow(
      asset,
      kind,
      `"${asset.file_name}" was declared as ${asset.mime_type} but its actual content doesn't match that file type, so it was not analyzed.`
    );
  }

  const dimension = dimensionForKind(kind);

  if (IMAGE_MIME_TYPES.has(asset.mime_type)) {
    const params = { fileName: asset.file_name, mimeType: asset.mime_type, base64Data };
    let content: string;
    let confidence: AssetEvidenceRow["confidence"] = "high";
    let isBusinessDocument = false;
    if (kind === "social_screenshot") {
      content = formatSocialScreenshotForEvidence(asset.file_name, await analyzeSocialScreenshot(params));
      // Say which listed account this screenshot belongs to, so the report
      // never mixes up the business's Instagram with its TikTok.
      if (profileLabel) content = `[Screenshot of the business's ${profileLabel} profile]\n${content}`;
      // A single snapshot the owner chose to share: real, but not a full picture.
      confidence = "medium";
    } else if (kind === "graphic") {
      content = formatGraphicForEvidence(asset.file_name, await analyzeGraphicAsset(params));
    } else {
      const analysis = await analyzeImageAsset(params);
      isBusinessDocument = isBusinessDocumentRole(analysis.assetRole);
      content = formatImageAnalysisForEvidence(asset.file_name, analysis);
    }
    await markStatus(supabase, asset.id, "analyzed");
    return {
      dimension,
      source_type: "uploaded_asset",
      source_reference: asset.file_name,
      asset_id: asset.id,
      kind,
      // An invoice or receipt is read, but it isn't evidence about the public brand.
      evidence_status: isBusinessDocument ? "inferred" : "observed",
      confidence: isBusinessDocument ? "low" : confidence,
      supports_dimensions: isBusinessDocument ? [] : supportsForKind(kind),
      profile_id: profileId,
      content,
    };
  }

  if (asset.mime_type === "application/pdf") {
    const analysis = await analyzeDocumentAsset({ fileName: asset.file_name, base64Data });
    await markStatus(supabase, asset.id, "analyzed");
    const isBusinessDocument = isBusinessDocumentRole(analysis.documentRole);
    return {
      dimension,
      source_type: "uploaded_asset",
      source_reference: asset.file_name,
      asset_id: asset.id,
      kind,
      evidence_status: isBusinessDocument ? "inferred" : "observed",
      confidence: isBusinessDocument ? "low" : "medium",
      supports_dimensions: isBusinessDocument ? [] : supportsForKind(kind),
      content: formatDocumentAnalysisForEvidence(asset.file_name, analysis),
    };
  }

  // The DB check constraint on mime_type should make this
  // unreachable, but never silently drop an asset without recording
  // something honest about it.
  await markStatus(supabase, asset.id, "skipped");
  return unavailableRow(asset, kind, `"${asset.file_name}" has an unsupported file type (${asset.mime_type}) and was not analyzed.`);
}

/** All frames of one video, analysed together in a single call. */
async function analyzeVideoUnit(supabase: AdminClient, frames: Asset[]): Promise<AssetEvidenceRow> {
  const lead = frames[0];
  const parsedLead = parseFrameFileName(lead.file_name);
  const videoName = parsedLead?.videoName ?? "video";

  const usable: { asset: Asset; label: string; mimeType: string; base64Data: string }[] = [];
  for (const asset of frames) {
    try {
      const { bytes, base64Data } = await downloadAsset(supabase, asset);
      if (!matchesDeclaredMimeType(bytes, asset.mime_type)) {
        await markStatus(supabase, asset.id, "failed");
        continue;
      }
      const parsed = parseFrameFileName(asset.file_name);
      const label = parsed
        ? `Frame ${parsed.index} of ${parsed.total} at ${formatTimestamp(parsed.seconds)}`
        : `Frame ${usable.length + 1}`;
      usable.push({ asset, label, mimeType: asset.mime_type, base64Data });
    } catch (err) {
      console.error(`[pipeline] could not load video frame ${asset.id}`, err);
      await markStatus(supabase, asset.id, "failed");
    }
  }

  if (usable.length === 0) {
    return {
      ...unavailableRow(lead, "video_frame", `The frames of video "${videoName}" could not be read, so it was not analyzed.`),
      covered_asset_ids: frames.slice(1).map((f) => f.id),
    };
  }

  const analysis = await analyzeVideoFrames({
    videoName,
    frames: usable.map((u) => ({ label: u.label, mimeType: u.mimeType, base64Data: u.base64Data })),
  });
  for (const u of usable) await markStatus(supabase, u.asset.id, "analyzed");

  return {
    dimension: dimensionForKind("video_frame"),
    source_type: "uploaded_asset",
    source_reference: videoName,
    asset_id: lead.id,
    kind: "video_frame",
    supports_dimensions: supportsForKind("video_frame"),
    covered_asset_ids: frames.slice(1).map((f) => f.id),
    evidence_status: "observed",
    // Stills only: no audio or motion, so never "high".
    confidence: "medium",
    content: formatVideoForEvidence(videoName, usable.length, analysis),
  };
}

/** All of ONE competitor's screenshots (at most 4), analysed together in a single call. */
async function analyzeCompetitorUnit(supabase: AdminClient, shots: Asset[], competitorName: string): Promise<AssetEvidenceRow> {
  const lead = shots[0];
  const usable: { asset: Asset; label: string; mimeType: string; base64Data: string }[] = [];
  for (const asset of shots) {
    try {
      const { bytes, base64Data } = await downloadAsset(supabase, asset);
      if (!matchesDeclaredMimeType(bytes, asset.mime_type) || !IMAGE_MIME_TYPES.has(asset.mime_type)) {
        await markStatus(supabase, asset.id, "failed");
        continue;
      }
      usable.push({ asset, label: `Screenshot ${usable.length + 1} (${asset.file_name})`, mimeType: asset.mime_type, base64Data });
    } catch (err) {
      console.error(`[pipeline] could not load competitor screenshot ${asset.id}`, err);
      await markStatus(supabase, asset.id, "failed");
    }
  }

  const base = {
    dimension: "competition" as const,
    source_type: "competitor" as const,
    source_reference: competitorName,
    asset_id: lead.id,
    kind: "competitor_screenshot" as const,
    covered_asset_ids: shots.slice(1).map((s) => s.id),
  };

  if (usable.length === 0) {
    return {
      ...base,
      evidence_status: "unavailable",
      confidence: "low",
      content: `The screenshots uploaded for competitor "${competitorName}" could not be read, so that competitor was not analysed.`,
    };
  }

  const analysis = await analyzeCompetitorScreenshots({
    competitorName,
    images: usable.map((u) => ({ label: u.label, mimeType: u.mimeType, base64Data: u.base64Data })),
  });
  for (const u of usable) await markStatus(supabase, u.asset.id, "analyzed");

  return {
    ...base,
    evidence_status: "observed",
    confidence: "medium",
    content: formatCompetitorProfileForEvidence(competitorName, usable.length, analysis),
  };
}

/**
 * Runs real OpenAI-vision/document analysis on every uploaded asset for an
 * audit (hardening pass Known Issue #1), persisting an honest
 * `analysis_status` on each asset and returning evidence rows. Each kind is
 * analysed with its own prompt and filed under the dimension it informs:
 * brand identity and graphics -> Visual, social screenshots -> Social, and
 * videos (sampled frames, analysed together) -> Content. A failure analyzing
 * one asset (bad download, API error, unsupported type) is recorded as
 * `unavailable` evidence and never blocks the other assets or the rest of
 * the pipeline — asset analysis is a best-effort enrichment, not a hard
 * dependency of audit completion.
 */
export async function analyzeAuditAssets(
  assets: Asset[],
  /** Competitor names by competitor id, for labelling competitor screenshot groups. */
  competitorNames: Map<string, string> = new Map(),
  /** Labels like "Instagram @handle" by social profile id, for labelling per-account screenshots. */
  profileLabels: Map<string, string> = new Map(),
  /** Called after each unit so a long run keeps proving it is making progress. */
  onProgress?: () => Promise<void> | void
): Promise<AssetEvidenceRow[]> {
  if (assets.length === 0) return [];

  const supabase = createAdminClient();
  const evidence: AssetEvidenceRow[] = [];

  for (const unit of planAnalysisUnits(assets)) {
    try {
      if (unit.kind === "video_frame") {
        evidence.push(await analyzeVideoUnit(supabase, unit.assets));
      } else if (unit.kind === "competitor_screenshot") {
        const competitorId = parseAssetType(unit.assets[0].asset_type).groupId ?? "";
        evidence.push(await analyzeCompetitorUnit(supabase, unit.assets, competitorNames.get(competitorId) ?? "a competitor"));
      } else {
        const profileId = unit.kind === "social_screenshot" ? parseAssetType(unit.assets[0].asset_type).groupId : null;
        evidence.push(
          await analyzeSingleAsset(supabase, unit.assets[0], unit.kind, profileId ? (profileLabels.get(profileId) ?? null) : null, profileId)
        );
      }
    } catch (err) {
      console.error(`[pipeline] asset analysis failed for ${unit.kind} ${unit.assets[0].id}`, err);
      const lead = unit.assets[0];
      evidence.push({
        ...unavailableRow(
          lead,
          unit.kind,
          `"${lead.file_name}" could not be analyzed (${err instanceof Error ? err.message : "unknown error"}). Recorded honestly rather than guessed at.`
        ),
        covered_asset_ids: unit.assets.slice(1).map((a) => a.id),
      });
      for (const asset of unit.assets) await markStatus(supabase, asset.id, "failed");
    }
    // Heartbeat: with up to ~70 images the analysis can run for minutes, and
    // the stale-audit sweep must not mistake that for a dead audit.
    if (onProgress) {
      try {
        await onProgress();
      } catch {
        /* a failed heartbeat must never fail the analysis */
      }
    }
  }

  return evidence;
}
