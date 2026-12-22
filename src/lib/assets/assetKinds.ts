// What a user can upload in the Website & social step, and how each kind
// is stored and analysed. Pure logic (no I/O) shared by the browser upload
// component, the upload server action and the analysis pipeline.
//
// `audit_assets.asset_type` is a free-text column, so kinds are encoded
// there without a migration:
//   brand_asset | social_screenshot[:<socialProfileId>] | graphic
//   | video_frame:<groupId> | competitor_screenshot:<competitorId>
// A social screenshot may be tied to one listed profile (so each account has
// its own 1-3 screenshots); the untagged form is only for older drafts.
// A video is never uploaded itself. The browser samples a handful of still
// frames from it and uploads those as "video_frame" assets that share one
// groupId, which the pipeline analyses together as one video.

import type { DimensionKey } from "@/types/database";

export const ASSET_KINDS = ["brand_asset", "social_screenshot", "graphic", "video_frame", "competitor_screenshot"] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

/** Total uploads per audit. Each image costs a vision call, so this is a cost guard. */
export const MAX_ASSETS_PER_AUDIT = 70;
/** Screenshots of ONE competitor's social pages. */
export const MAX_SCREENSHOTS_PER_COMPETITOR = 4;
/** Screenshots of ONE of the business's own listed social accounts. */
export const MAX_SCREENSHOTS_PER_PROFILE = 3;
export const MAX_FRAMES_PER_VIDEO = 15;
export const DEFAULT_FRAME_COUNT = 12;
export const MAX_VIDEOS_PER_AUDIT = 2;
/** Longest video accepted (5 minutes). Checked in the browser and again from the frame timestamps on the server. */
export const MAX_VIDEO_SECONDS = 5 * 60;
/** Videos are read in the browser and never uploaded, so this is only a "will it load" guard. */
export const MAX_VIDEO_FILE_BYTES = 500 * 1024 * 1024;

export const ASSET_KIND_LABELS: Record<AssetKind, string> = {
  brand_asset: "Brand identity",
  social_screenshot: "Social profile screenshots",
  graphic: "Graphics and posts",
  video_frame: "Videos",
  competitor_screenshot: "Competitor screenshots",
};

const VIDEO_PREFIX = "video_frame:";
const COMPETITOR_PREFIX = "competitor_screenshot:";
const SOCIAL_PREFIX = "social_screenshot:";
const GROUP_ID_PATTERN = /^[a-z0-9]{6,16}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function buildAssetType(kind: AssetKind, groupId?: string): string {
  if (kind === "social_screenshot" && groupId) {
    if (!UUID_PATTERN.test(groupId)) throw new Error("Social screenshots need a valid profile id.");
    return `${SOCIAL_PREFIX}${groupId}`;
  }
  if (kind === "competitor_screenshot") {
    if (!groupId || !UUID_PATTERN.test(groupId)) throw new Error("Competitor screenshots need a competitor id.");
    return `${COMPETITOR_PREFIX}${groupId}`;
  }
  if (kind !== "video_frame") return kind;
  if (!groupId || !GROUP_ID_PATTERN.test(groupId)) throw new Error("Video frames need a group id.");
  return `${VIDEO_PREFIX}${groupId}`;
}

export function isValidAssetType(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  if (raw === "brand_asset" || raw === "social_screenshot" || raw === "graphic") return true;
  if (raw.startsWith(COMPETITOR_PREFIX)) return UUID_PATTERN.test(raw.slice(COMPETITOR_PREFIX.length));
  if (raw.startsWith(SOCIAL_PREFIX)) return UUID_PATTERN.test(raw.slice(SOCIAL_PREFIX.length));
  return raw.startsWith(VIDEO_PREFIX) && GROUP_ID_PATTERN.test(raw.slice(VIDEO_PREFIX.length));
}

/** Unknown or legacy values (everything uploaded before kinds existed is "brand_asset") read as brand assets. */
export function parseAssetType(raw: string | null | undefined): { kind: AssetKind; groupId: string | null } {
  if (typeof raw === "string" && isValidAssetType(raw)) {
    if (raw.startsWith(VIDEO_PREFIX)) return { kind: "video_frame", groupId: raw.slice(VIDEO_PREFIX.length) };
    if (raw.startsWith(COMPETITOR_PREFIX)) return { kind: "competitor_screenshot", groupId: raw.slice(COMPETITOR_PREFIX.length) };
    if (raw.startsWith(SOCIAL_PREFIX)) return { kind: "social_screenshot", groupId: raw.slice(SOCIAL_PREFIX.length) };
    return { kind: raw as AssetKind, groupId: null };
  }
  return { kind: "brand_asset", groupId: null };
}

/** Random id tying one video's frames together. Uses Web Crypto, available in browsers and Node. */
export function newVideoGroupId(): string {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 10);
}

/** Which audit dimension a kind's analysis is filed under. */
export function dimensionForKind(kind: AssetKind): DimensionKey {
  switch (kind) {
    case "social_screenshot":
      return "social";
    case "video_frame":
      return "content";
    case "competitor_screenshot":
      return "competition";
    default:
      return "visual";
  }
}

// --- Video frame sampling -------------------------------------------------

/** True when a frame's timestamp (from its file name) is past the video length limit, with a few seconds of slack. */
export function frameExceedsVideoLimit(frameFileName: string): boolean {
  const parsed = parseFrameFileName(frameFileName);
  return parsed !== null && parsed.seconds > MAX_VIDEO_SECONDS + 5;
}

export function formatTimestamp(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Seconds at which to grab frames. The first frame is an early "hook"
 * frame (the opening seconds decide whether anyone keeps watching); the
 * rest sit at the centres of equal slices of the video.
 */
export function pickFrameTimes(durationSeconds: number, count: number = DEFAULT_FRAME_COUNT): number[] {
  const n = Math.min(MAX_FRAMES_PER_VIDEO, Math.max(1, Math.floor(count)));
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return [0];
  const last = Math.max(0, durationSeconds - 0.1);
  const times = [Math.min(1, (durationSeconds * 0.5) / n)];
  for (let i = 1; i < n; i += 1) times.push((durationSeconds * (i + 0.5)) / n);
  return times.map((t) => Math.round(Math.min(t, last) * 10) / 10);
}

function videoBaseName(fileName: string): string {
  return fileName
    .replace(/\.[a-z0-9]{1,5}$/i, "")
    .replace(/[^a-zA-Z0-9 _-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60) || "video";
}

export function frameFileName(videoFileName: string, index: number, total: number, seconds: number): string {
  return `${videoBaseName(videoFileName)} - frame ${index + 1} of ${total} (${formatTimestamp(seconds)}).jpg`;
}

export interface ParsedFrameName {
  videoName: string;
  index: number;
  total: number;
  seconds: number;
}

export function parseFrameFileName(fileName: string): ParsedFrameName | null {
  const m = fileName.match(/^(.*) - frame (\d+) of (\d+) \((\d+):(\d{2})\)\.jpg$/);
  if (!m) return null;
  return { videoName: m[1], index: Number(m[2]), total: Number(m[3]), seconds: Number(m[4]) * 60 + Number(m[5]) };
}

// --- Analysis planning ----------------------------------------------------

export interface AssetLike {
  id: string;
  file_name: string;
  asset_type: string;
  created_at?: string;
}

export interface AnalysisUnit<T extends AssetLike> {
  kind: AssetKind;
  /** One asset, except for video units (every frame, in order) and competitor units (that competitor's screenshots). */
  assets: T[];
}

/**
 * Turns the audit's flat asset list into units of analysis: each image or
 * PDF on its own, and all frames of one video together (in frame order).
 * Units come out in upload order, a video at its first frame's position.
 */
export function planAnalysisUnits<T extends AssetLike>(assets: T[]): AnalysisUnit<T>[] {
  const units: AnalysisUnit<T>[] = [];
  const groups = new Map<string, AnalysisUnit<T>>();
  for (const asset of assets) {
    const { kind, groupId } = parseAssetType(asset.asset_type);
    if ((kind === "video_frame" || kind === "competitor_screenshot") && groupId) {
      // One unit per video (its frames) and per competitor (its screenshots).
      const key = `${kind}:${groupId}`;
      const existing = groups.get(key);
      if (existing) {
        existing.assets.push(asset);
      } else {
        const unit: AnalysisUnit<T> = { kind, assets: [asset] };
        groups.set(key, unit);
        units.push(unit);
      }
    } else {
      units.push({ kind: kind === "video_frame" || kind === "competitor_screenshot" ? "brand_asset" : kind, assets: [asset] });
    }
  }
  for (const unit of groups.values()) {
    if (unit.kind !== "video_frame") continue;
    unit.assets.sort((a, b) => (parseFrameFileName(a.file_name)?.index ?? 0) - (parseFrameFileName(b.file_name)?.index ?? 0));
  }
  return units;
}
