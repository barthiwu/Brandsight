"use client";

import type { ReactNode } from "react";
import { Alert } from "@/components/ui/Alert";
import { FilePickerButton } from "./FilePickerButton";
import type { AuditAssetsApi, UploadedAsset } from "./useAuditAssets";
import {
  DEFAULT_FRAME_COUNT,
  MAX_ASSETS_PER_AUDIT,
  MAX_VIDEOS_PER_AUDIT,
  MAX_VIDEO_SECONDS,
  formatTimestamp,
  parseAssetType,
} from "@/lib/assets/assetKinds";

export type { UploadedAsset };

function Zone({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-(--color-border) p-4">
      <h3 className="text-sm font-semibold text-(--color-text)">{title}</h3>
      <p className="text-xs text-(--color-text-secondary)">{description}</p>
      {children}
    </section>
  );
}

function ImageList({ assets, kind, busy, onRemove }: { assets: UploadedAsset[]; kind: "brand_asset" | "graphic"; busy: boolean; onRemove: (ids: string[]) => void }) {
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

/** Older drafts may hold social screenshots that aren't tied to an account; they stay visible and removable. */
function LegacySocialList({ assets, busy, onRemove }: { assets: UploadedAsset[]; busy: boolean; onRemove: (ids: string[]) => void }) {
  const items = assets.filter((a) => {
    const parsed = parseAssetType(a.asset_type);
    return parsed.kind === "social_screenshot" && !parsed.groupId;
  });
  if (items.length === 0) return null;
  return (
    <Zone title="Earlier social screenshots" description="Uploaded before screenshots were tied to each account. They are still used. Remove them and add new ones on the account itself if you prefer.">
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
    </Zone>
  );
}

function VideoList({ assets, busy, onRemove }: { assets: UploadedAsset[]; busy: boolean; onRemove: (ids: string[]) => void }) {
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

/**
 * The general upload area: brand identity, graphics and videos. Screenshots
 * of social accounts live on each account's own card (Competitors step and
 * the social accounts list below), all sharing the same `uploader`.
 */
export function AssetUploadField({ uploader, prospect = false }: { uploader: AuditAssetsApi; /** An outside-in review: the material belongs to the prospect, not the person filling this in. */ prospect?: boolean }) {
  const { assets, busy, error, disabled, videoCount } = uploader;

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
        to your account. Screenshots of {prospect ? "their" : "your"} social accounts go on each account above; competitor screenshots go on each
        competitor in the Competitors step.
      </p>

      <Zone title="Brand identity" description="Logo or brand guidelines. PNG, JPG, WEBP or PDF, up to 10MB each.">
        <FilePickerButton
          label="Choose files"
          ariaLabel="Upload brand assets (logo, guidelines)"
          accept="image/png,image/jpeg,image/webp,application/pdf"
          multiple
          disabled={disabled}
          onFiles={(f) => void uploader.uploadImages(f, "brand_asset")}
        />
        <ImageList assets={assets} kind="brand_asset" busy={busy !== null} onRemove={(ids) => void uploader.remove(ids)} />
      </Zone>

      <Zone
        title="Graphics and posts"
        description={`${prospect ? "Their" : "Your"} best or most recent post designs, flyers, ads and other graphics${prospect ? " (screenshots you took of their public posts work well)" : ""}. The AI reviews design quality, the message and hook, and overall content quality.`}
      >
        <FilePickerButton
          label="Choose graphics"
          ariaLabel="Upload graphics and posts"
          accept="image/png,image/jpeg,image/webp"
          multiple
          disabled={disabled}
          onFiles={(f) => void uploader.uploadImages(f, "graphic")}
        />
        <ImageList assets={assets} kind="graphic" busy={busy !== null} onRemove={(ids) => void uploader.remove(ids)} />
      </Zone>

      <LegacySocialList assets={assets} busy={busy !== null} onRemove={(ids) => void uploader.remove(ids)} />

      <Zone
        title="Videos"
        description={`Pick a video up to ${formatTimestamp(MAX_VIDEO_SECONDS)} long (MP4, MOV or WebM). Your browser takes ${DEFAULT_FRAME_COUNT} key frames from it and only those images are uploaded; the video file itself never leaves your device. The AI reviews the opening hook, visual variety, on-screen text, production quality and branding. Sound and motion are not analysed. Up to ${MAX_VIDEOS_PER_AUDIT} videos.`}
      >
        <FilePickerButton
          label="Choose a video"
          ariaLabel="Upload a video"
          accept="video/mp4,video/quicktime,video/webm,video/*"
          disabled={disabled || videoCount >= MAX_VIDEOS_PER_AUDIT}
          onFiles={(f) => void uploader.uploadVideo(f[0])}
        />
        <VideoList assets={assets} busy={busy !== null} onRemove={(ids) => void uploader.remove(ids)} />
      </Zone>

      {busy && <span className="text-xs text-(--color-text-secondary)">{busy}</span>}
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}
