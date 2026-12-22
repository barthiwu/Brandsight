"use client";

import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { deleteAssetAction, requestAssetUploadAction } from "@/lib/actions/assets";
import { Alert } from "@/components/ui/Alert";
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
  type AssetKind,
} from "@/lib/assets/assetKinds";
import { extractVideoFrames } from "@/lib/assets/videoFrames";

// Matches STORAGE_BUCKET_NAME / the bucket created in
// supabase/migrations/0006_storage.sql. Not sensitive — bucket access is
// controlled by the signed upload token and storage RLS, not by secrecy
// of the name — so it's fine to inline here rather than add a second
// NEXT_PUBLIC_ env var for it.
const BUCKET = "brand-assets";

export interface UploadedAsset {
  id: string;
  file_name: string;
  asset_type: string;
}

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

function UploadIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 16V4m0 0L7 9m5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A real, button-looking file picker: the native input is visually hidden and its label is styled as a button. */
function FilePickerButton({
  label,
  ariaLabel,
  accept,
  multiple,
  disabled,
  onFiles,
}: {
  label: string;
  ariaLabel: string;
  accept: string;
  multiple?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <label
      aria-disabled={disabled || undefined}
      className={`inline-flex w-fit items-center gap-2 rounded-lg border border-(--color-border) bg-(--color-surface) px-4 py-2.5 text-sm font-medium text-(--color-text) transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--color-blue) ${
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-(--color-bg)"
      }`}
    >
      <UploadIcon />
      {label}
      <input
        ref={inputRef}
        type="file"
        aria-label={ariaLabel}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          // Reset so picking the same file again still fires onChange.
          if (inputRef.current) inputRef.current.value = "";
          if (files.length > 0) onFiles(files);
        }}
      />
    </label>
  );
}

function Zone({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-(--color-border) p-4">
      <h3 className="text-sm font-semibold text-(--color-text)">{title}</h3>
      <p className="text-xs text-(--color-text-secondary)">{description}</p>
      {children}
    </section>
  );
}

function ImageList({
  assets,
  kind,
  busy,
  onRemove,
}: {
  assets: UploadedAsset[];
  kind: Exclude<AssetKind, "video_frame">;
  busy: boolean;
  onRemove: (ids: string[]) => void;
}) {
  const items = assets.filter((a) => parseAssetType(a.asset_type).kind === kind);
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1 text-xs text-(--color-text-secondary)">
      {items.map((a) => (
        <li key={a.id} className="flex items-center justify-between gap-3">
          <span className="truncate">✓ {a.file_name}</span>
          <button
            type="button"
            disabled={busy}
            onClick={() => onRemove([a.id])}
            className="shrink-0 font-medium text-(--color-danger) hover:underline disabled:opacity-50"
          >
            Remove
          </button>
        </li>
      ))}
    </ul>
  );
}

function VideoList({
  assets,
  busy,
  onRemove,
}: {
  assets: UploadedAsset[];
  busy: boolean;
  onRemove: (ids: string[]) => void;
}) {
  const groups = new Map<string, UploadedAsset[]>();
  for (const a of assets) {
    if (parseAssetType(a.asset_type).kind !== "video_frame") continue;
    groups.set(a.asset_type, [...(groups.get(a.asset_type) ?? []), a]);
  }
  if (groups.size === 0) return null;
  return (
    <ul className="flex flex-col gap-1 text-xs text-(--color-text-secondary)">
      {Array.from(groups.entries()).map(([type, frames]) => {
        const name = frames[0].file_name.replace(/ - frame \d+ of \d+ \(\d+:\d{2}\)\.jpg$/, "");
        return (
          <li key={type} className="flex items-center justify-between gap-3">
            <span className="truncate">
              ✓ {name} ({frames.length} key frame{frames.length === 1 ? "" : "s"})
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => onRemove(frames.map((f) => f.id))}
              className="shrink-0 font-medium text-(--color-danger) hover:underline disabled:opacity-50"
            >
              Remove
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function AssetUploadField({ auditId, initialAssets = [] }: { auditId: string; initialAssets?: UploadedAsset[] }) {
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

  async function handleImages(files: File[], kind: Exclude<AssetKind, "video_frame">) {
    setError(null);
    if (files.length > remaining) {
      setError(`You can add ${remaining} more file${remaining === 1 ? "" : "s"} (the limit is ${MAX_ASSETS_PER_AUDIT} per audit).`);
      return;
    }
    for (let i = 0; i < files.length; i += 1) {
      setBusy(`Uploading ${i + 1} of ${files.length}…`);
      const stored = await uploadOne(files[i], kind, kind === "brand_asset");
      if (!stored) break;
      setAssets((prev) => [...prev, stored]);
    }
    setBusy(null);
  }

  async function handleVideo(files: File[]) {
    setError(null);
    const file = files[0];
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

  async function removeAssets(ids: string[]) {
    setError(null);
    setBusy("Removing…");
    await Promise.all(ids.map((id) => deleteAssetAction(id)));
    setAssets((prev) => prev.filter((a) => !ids.includes(a.id)));
    setBusy(null);
  }

  const disabled = busy !== null || remaining <= 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-medium text-(--color-text)">Visual evidence (optional)</h2>
        <span className="text-xs text-(--color-text-secondary)">
          {assets.length} of {MAX_ASSETS_PER_AUDIT} files
        </span>
      </div>
      <p className="text-xs text-(--color-text-secondary)">
        The more real material you add, the more specific the audit gets. Everything here is analysed by AI and stays private
        to your account.
      </p>

      <Zone title="Brand identity" description="Logo or brand guidelines. PNG, JPG, WEBP or PDF, up to 10MB each.">
        <FilePickerButton
          label="Choose files"
          ariaLabel="Upload brand assets (logo, guidelines)"
          accept="image/png,image/jpeg,image/webp,application/pdf"
          multiple
          disabled={disabled}
          onFiles={(f) => void handleImages(f, "brand_asset")}
        />
        <ImageList assets={assets} kind="brand_asset" busy={busy !== null} onRemove={(ids) => void removeAssets(ids)} />
      </Zone>

      <Zone
        title="Social profile screenshots"
        description="Screenshots of your Instagram, TikTok or Facebook profile page and your recent posts grid. The AI reads what is visible: bio, profile completeness, how consistent the grid looks, content mix, and any follower or like counts shown. 2 to 6 screenshots work best."
      >
        <FilePickerButton
          label="Choose screenshots"
          ariaLabel="Upload social profile screenshots"
          accept="image/png,image/jpeg,image/webp"
          multiple
          disabled={disabled}
          onFiles={(f) => void handleImages(f, "social_screenshot")}
        />
        <ImageList assets={assets} kind="social_screenshot" busy={busy !== null} onRemove={(ids) => void removeAssets(ids)} />
      </Zone>

      <Zone
        title="Graphics and posts"
        description="Your best or most recent post designs, flyers, ads and other graphics. The AI reviews design quality, the message and hook, and overall content quality."
      >
        <FilePickerButton
          label="Choose graphics"
          ariaLabel="Upload graphics and posts"
          accept="image/png,image/jpeg,image/webp"
          multiple
          disabled={disabled}
          onFiles={(f) => void handleImages(f, "graphic")}
        />
        <ImageList assets={assets} kind="graphic" busy={busy !== null} onRemove={(ids) => void removeAssets(ids)} />
      </Zone>

      <Zone
        title="Videos"
        description={`Pick a short video (MP4, MOV or WebM). Your browser takes ${DEFAULT_FRAME_COUNT} key frames from it and only those images are uploaded; the video file itself never leaves your device. The AI reviews the opening hook, visual variety, on-screen text, production quality and branding. Sound and motion are not analysed. Up to ${MAX_VIDEOS_PER_AUDIT} videos.`}
      >
        <FilePickerButton
          label="Choose a video"
          ariaLabel="Upload a video"
          accept="video/mp4,video/quicktime,video/webm,video/*"
          disabled={disabled || videoCount >= MAX_VIDEOS_PER_AUDIT}
          onFiles={(f) => void handleVideo(f)}
        />
        <VideoList assets={assets} busy={busy !== null} onRemove={(ids) => void removeAssets(ids)} />
      </Zone>

      {busy && <span className="text-xs text-(--color-text-secondary)">{busy}</span>}
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}
