"use client";

// All upload state for one draft audit, in one place, so the same files can
// be managed from several screens: each competitor's card, each social
// account's card, and the general upload area.

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { deleteAssetAction, requestAssetUploadAction } from "@/lib/actions/assets";
import { ALLOWED_ASSET_MIME_TYPES, MAX_ASSET_FILE_SIZE_BYTES } from "@/lib/validation/schemas";
import {
  DEFAULT_FRAME_COUNT,
  MAX_ASSETS_PER_AUDIT,
  MAX_VIDEOS_PER_AUDIT,
  MAX_VIDEO_FILE_BYTES,
  buildAssetType,
  frameFileName,
  newVideoGroupId,
  parseAssetType,
} from "@/lib/assets/assetKinds";
import { extractVideoFrames } from "@/lib/assets/videoFrames";

// Matches STORAGE_BUCKET_NAME / the bucket created in
// supabase/migrations/0006_storage.sql. Not sensitive — bucket access is
// controlled by the signed upload token and storage RLS, not by secrecy
// of the name.
const BUCKET = "brand-assets";
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

export interface UploadedAsset {
  id: string;
  file_name: string;
  asset_type: string;
}

export interface AuditAssetsApi {
  assets: UploadedAsset[];
  /** What is happening right now ("Uploading 2 of 3…"), or null when idle. */
  busy: string | null;
  error: string | null;
  /** Files that can still be added to this audit. */
  remaining: number;
  /** True while something is uploading or the audit is full. */
  disabled: boolean;
  videoCount: number;
  uploadImages: (files: File[], kind: "brand_asset" | "graphic") => Promise<void>;
  /** Screenshots tied to one competitor or one social account, up to `max` each. */
  uploadTagged: (kind: "competitor_screenshot" | "social_screenshot", id: string, files: File[], max: number) => Promise<void>;
  uploadVideo: (file: File) => Promise<void>;
  remove: (ids: string[]) => Promise<void>;
  /** Drops files from view after their account was removed (the server has already deleted them). */
  forget: (assetType: string) => void;
}

export function useAuditAssets(auditId: string, initialAssets: UploadedAsset[] = []): AuditAssetsApi {
  const [assets, setAssets] = useState<UploadedAsset[]>(initialAssets);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const remaining = MAX_ASSETS_PER_AUDIT - assets.length;
  const videoCount = new Set(assets.filter((a) => parseAssetType(a.asset_type).kind === "video_frame").map((a) => a.asset_type)).size;

  /** Uploads one image/PDF. Returns the stored asset, or sets an error and returns null. */
  async function uploadOne(file: File, assetType: string, allowPdf: boolean): Promise<UploadedAsset | null> {
    const allowed: readonly string[] = allowPdf ? ALLOWED_ASSET_MIME_TYPES : IMAGE_TYPES;
    if (!allowed.includes(file.type)) {
      setError(allowPdf ? `"${file.name}" isn't supported. Use PNG, JPG, WEBP or PDF.` : `"${file.name}" isn't supported. Use PNG, JPG or WEBP images.`);
      return null;
    }
    if (file.size > MAX_ASSET_FILE_SIZE_BYTES) {
      setError(`"${file.name}" is over 10MB.`);
      return null;
    }

    const result = await requestAssetUploadAction(auditId, file.name, file.type, file.size, assetType);
    if (!result.ok || !result.path || !result.token || !result.assetId) {
      setError(result.error ?? "Upload failed.");
      return null;
    }

    const supabase = createClient();
    const { error: uploadError } = await supabase.storage.from(BUCKET).uploadToSignedUrl(result.path, result.token, file);
    if (uploadError) {
      // Don't leave a "pending" record behind for a file that never arrived.
      await deleteAssetAction(result.assetId);
      setError(`Could not upload "${file.name}".`);
      return null;
    }
    return { id: result.assetId, file_name: file.name, asset_type: assetType };
  }

  async function uploadAll(files: File[], assetType: string, allowPdf: boolean) {
    for (let i = 0; i < files.length; i += 1) {
      setBusy(`Uploading ${i + 1} of ${files.length}…`);
      const stored = await uploadOne(files[i], assetType, allowPdf);
      if (!stored) break;
      setAssets((prev) => [...prev, stored]);
    }
    setBusy(null);
  }

  async function uploadImages(files: File[], kind: "brand_asset" | "graphic") {
    setError(null);
    if (files.length > remaining) {
      setError(`You can add ${remaining} more file${remaining === 1 ? "" : "s"} (the limit is ${MAX_ASSETS_PER_AUDIT} per audit).`);
      return;
    }
    await uploadAll(files, kind, kind === "brand_asset");
  }

  async function uploadTagged(kind: "competitor_screenshot" | "social_screenshot", id: string, files: File[], max: number) {
    setError(null);
    const type = buildAssetType(kind, id);
    const room = max - assets.filter((a) => a.asset_type === type).length;
    if (files.length > room) {
      setError(
        room <= 0
          ? `This account already has the maximum of ${max} screenshots.`
          : `You can add ${room} more screenshot${room === 1 ? "" : "s"} here (the limit is ${max}).`
      );
      return;
    }
    if (files.length > remaining) {
      setError(`You can add ${remaining} more file${remaining === 1 ? "" : "s"} (the limit is ${MAX_ASSETS_PER_AUDIT} per audit).`);
      return;
    }
    await uploadAll(files, type, false);
  }

  async function uploadVideo(file: File) {
    setError(null);
    if (!file.type.startsWith("video/")) {
      setError(`"${file.name}" isn't a video file.`);
      return;
    }
    if (file.size > MAX_VIDEO_FILE_BYTES) {
      setError("That video is over 500MB. Pick a shorter cut.");
      return;
    }
    if (videoCount >= MAX_VIDEOS_PER_AUDIT) {
      setError(`You can add up to ${MAX_VIDEOS_PER_AUDIT} videos per audit.`);
      return;
    }
    if (remaining < DEFAULT_FRAME_COUNT) {
      setError(`There isn't room for a video's ${DEFAULT_FRAME_COUNT} frames. Remove a file first.`);
      return;
    }

    try {
      setBusy("Reading the video in your browser…");
      // Throws a plain-English error when the video is longer than the limit.
      const frames = await extractVideoFrames(file, DEFAULT_FRAME_COUNT);
      const assetType = buildAssetType("video_frame", newVideoGroupId());
      for (let i = 0; i < frames.length; i += 1) {
        setBusy(`Uploading key frame ${i + 1} of ${frames.length}…`);
        const frameFile = new File([frames[i].blob], frameFileName(file.name, i, frames.length, frames[i].seconds), { type: "image/jpeg" });
        const stored = await uploadOne(frameFile, assetType, false);
        if (!stored) break;
        setAssets((prev) => [...prev, stored]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that video.");
    }
    setBusy(null);
  }

  async function remove(ids: string[]) {
    setError(null);
    setBusy("Removing…");
    await Promise.all(ids.map((id) => deleteAssetAction(id)));
    setAssets((prev) => prev.filter((a) => !ids.includes(a.id)));
    setBusy(null);
  }

  function forget(assetType: string) {
    setAssets((prev) => prev.filter((a) => a.asset_type !== assetType));
  }

  return {
    assets,
    busy,
    error,
    remaining,
    disabled: busy !== null || remaining <= 0,
    videoCount,
    uploadImages,
    uploadTagged,
    uploadVideo,
    remove,
    forget,
  };
}
