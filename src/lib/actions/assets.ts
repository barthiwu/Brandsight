"use server";

import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { assetUploadMetaSchema } from "@/lib/validation/schemas";
import {
  MAX_ASSETS_PER_AUDIT,
  MAX_FRAMES_PER_VIDEO,
  MAX_SCREENSHOTS_PER_COMPETITOR,
  MAX_SCREENSHOTS_PER_PROFILE,
  MAX_VIDEO_SECONDS,
  frameExceedsVideoLimit,
  formatTimestamp,
  parseAssetType,
} from "@/lib/assets/assetKinds";
import { RATE_LIMITS } from "@/lib/security/rateLimit";
import { checkUsageRateLimit } from "@/lib/security/usagePolicy";

const BUCKET = process.env.STORAGE_BUCKET_NAME ?? "brand-assets";

export interface RequestUploadResult {
  ok: boolean;
  error?: string;
  assetId?: string;
  path?: string;
  token?: string;
}

/**
 * Issues a short-lived signed upload URL/token for a brand asset (spec
 * §56, §26). The browser uploads the bytes directly to Supabase Storage
 * with the returned token — file contents never pass through our server.
 * A pending `audit_assets` row is created up front so the record exists
 * even if the client-side upload never completes (visible to the owner
 * as `analysis_status: pending`, harmless if orphaned).
 */
export async function requestAssetUploadAction(
  auditId: string,
  fileName: string,
  mimeType: string,
  fileSize: number,
  assetType: string = "brand_asset"
): Promise<RequestUploadResult> {
  const parsed = assetUploadMetaSchema.safeParse({
    audit_id: auditId,
    file_name: fileName,
    mime_type: mimeType,
    file_size: fileSize,
    asset_type: assetType,
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid file." };

  // Only brand identity uploads may be PDFs, and video frames are always JPEG stills.
  const { kind } = parseAssetType(parsed.data.asset_type);
  if (kind !== "brand_asset" && parsed.data.mime_type === "application/pdf") {
    return { ok: false, error: "PDFs can only be added as brand identity files." };
  }
  if (kind === "video_frame" && parsed.data.mime_type !== "image/jpeg") {
    return { ok: false, error: "Video frames must be JPEG images." };
  }
  // The video itself never reaches the server, but every frame's file name
  // carries its timestamp, so a video past the limit is caught here too.
  if (kind === "video_frame" && frameExceedsVideoLimit(parsed.data.file_name)) {
    return { ok: false, error: `Videos can be at most ${formatTimestamp(MAX_VIDEO_SECONDS)} long.` };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not signed in." };

  const rl = await checkUsageRateLimit(user, `asset-upload:${user.id}`, RATE_LIMITS.assetUpload);
  if (!rl.allowed) return { ok: false, error: "Too many uploads. Please try again later." };

  // Ownership is enforced by RLS on the insert below (the audit must
  // belong to this user for the row to be accepted), but audit *type* and
  // *status* are not something RLS encodes, so check them explicitly here
  // rather than trusting the client to only show the upload UI for deep,
  // draft audits (hardening pass Known Issue #6 — the Quick/Deep
  // distinction must be enforced server-side, not just hidden in the UI).
  const { data: audit } = await supabase.from("audits").select("audit_type, status, owner_id, brand_id").eq("id", auditId).maybeSingle();
  if (!audit || audit.owner_id !== user.id) return { ok: false, error: "Audit not found." };
  if (audit.audit_type !== "deep") return { ok: false, error: "Brand assets can only be uploaded for deep audits." };
  if (audit.status !== "draft") return { ok: false, error: "This audit is no longer accepting uploads." };

  // Cost guard: every image is a paid vision call, so cap uploads per audit
  // (and frames per video) however the client behaves.
  const { count: assetCount } = await supabase
    .from("audit_assets")
    .select("id", { count: "exact", head: true })
    .eq("audit_id", auditId);
  if ((assetCount ?? 0) >= MAX_ASSETS_PER_AUDIT) {
    return { ok: false, error: `You can add up to ${MAX_ASSETS_PER_AUDIT} files per audit. Remove one to add another.` };
  }
  if (kind === "video_frame") {
    const { count: frameCount } = await supabase
      .from("audit_assets")
      .select("id", { count: "exact", head: true })
      .eq("audit_id", auditId)
      .eq("asset_type", parsed.data.asset_type);
    if ((frameCount ?? 0) >= MAX_FRAMES_PER_VIDEO) {
      return { ok: false, error: `A video can have at most ${MAX_FRAMES_PER_VIDEO} frames.` };
    }
  }

  if (kind === "competitor_screenshot") {
    // The competitor must belong to THIS audit's brand, and each one is
    // capped (enforced here, whatever the browser sends).
    const competitorId = parseAssetType(parsed.data.asset_type).groupId;
    const { data: competitor } = await supabase
      .from("competitors")
      .select("id")
      .eq("id", competitorId ?? "")
      .eq("brand_id", audit.brand_id)
      .maybeSingle();
    if (!competitor) return { ok: false, error: "That competitor isn't on this brand." };
    const { count: shotCount } = await supabase
      .from("audit_assets")
      .select("id", { count: "exact", head: true })
      .eq("audit_id", auditId)
      .eq("asset_type", parsed.data.asset_type);
    if ((shotCount ?? 0) >= MAX_SCREENSHOTS_PER_COMPETITOR) {
      return { ok: false, error: `You can add up to ${MAX_SCREENSHOTS_PER_COMPETITOR} screenshots per competitor.` };
    }
  }

  if (kind === "social_screenshot") {
    const profileId = parseAssetType(parsed.data.asset_type).groupId;
    // Screenshots tied to one listed account: it must be on this audit's
    // brand, and each account is capped (enforced here, whatever the browser sends).
    if (profileId) {
      const { data: profile } = await supabase
        .from("social_profiles")
        .select("id")
        .eq("id", profileId)
        .eq("brand_id", audit.brand_id)
        .maybeSingle();
      if (!profile) return { ok: false, error: "That social account isn't on this brand." };
      const { count: profileShots } = await supabase
        .from("audit_assets")
        .select("id", { count: "exact", head: true })
        .eq("audit_id", auditId)
        .eq("asset_type", parsed.data.asset_type);
      if ((profileShots ?? 0) >= MAX_SCREENSHOTS_PER_PROFILE) {
        return { ok: false, error: `You can add up to ${MAX_SCREENSHOTS_PER_PROFILE} screenshots per social account.` };
      }
    }
  }

  const safeName = parsed.data.file_name.replace(/[^a-zA-Z0-9_.-]/g, "_").slice(0, 120);
  const path = `${user.id}/${auditId}/${randomUUID()}-${safeName}`;

  const { data: signed, error: signError } = await supabase.storage.from(BUCKET).createSignedUploadUrl(path);
  if (signError || !signed) return { ok: false, error: "Could not prepare upload." };

  const { data: assetRow, error: insertError } = await supabase
    .from("audit_assets")
    .insert({
      audit_id: auditId,
      owner_id: user.id,
      file_name: parsed.data.file_name,
      storage_path: path,
      mime_type: parsed.data.mime_type,
      file_size: parsed.data.file_size,
      asset_type: parsed.data.asset_type,
      analysis_status: "pending",
    })
    .select("id")
    .single();

  if (insertError || !assetRow) return { ok: false, error: "Could not record upload." };

  return { ok: true, assetId: assetRow.id, path: signed.path, token: signed.token };
}

export async function deleteAssetAction(assetId: string) {
  const supabase = await createClient();
  // RLS scopes this lookup to the caller's own assets. Only draft audits
  // may change their uploads: removing a file mid-analysis would race the
  // pipeline that is reading it.
  const { data: asset } = await supabase
    .from("audit_assets")
    .select("storage_path, audits(status)")
    .eq("id", assetId)
    .maybeSingle();
  const status = (asset as unknown as { audits: { status: string } | null } | null)?.audits?.status;
  if (asset && status === "draft") {
    await supabase.storage.from(BUCKET).remove([asset.storage_path]);
    await supabase.from("audit_assets").delete().eq("id", assetId);
  }
}
