"use client";

import { FilePickerButton } from "./FilePickerButton";
import type { AuditAssetsApi } from "./useAuditAssets";
import { buildAssetType } from "@/lib/assets/assetKinds";

/** What to capture for one social account; shown beside that account's upload button. */
export const SOCIAL_CAPTURE_GUIDE =
  "The AI reads everything visible: bio, every word on the page, the posts in the grid one by one, buttons and links, and any follower or like counts. Good captures: the top of the profile (photo, bio, link, follower numbers), the post grid scrolled to about 12 posts, and one of your best posts with likes and comments showing.";

/** The same guide, worded for someone capturing a prospect's public profile rather than their own. */
export const PROSPECT_SOCIAL_CAPTURE_GUIDE = SOCIAL_CAPTURE_GUIDE.replace("one of your best posts", "one of their best posts");

/**
 * The screenshots for ONE account (a competitor, or one of the business's
 * own listed social accounts): how many there are, a picker, and the list
 * with a Remove button each. Can be opened again later to add more.
 */
export function ScreenshotSlot({
  uploader,
  kind,
  id,
  max,
  accountLabel,
  hint,
}: {
  uploader: AuditAssetsApi;
  kind: "competitor_screenshot" | "social_screenshot";
  id: string;
  max: number;
  accountLabel: string;
  hint?: string;
}) {
  const type = buildAssetType(kind, id);
  const shots = uploader.assets.filter((a) => a.asset_type === type);
  const full = shots.length >= max;

  return (
    <div className="flex flex-col gap-2 rounded-lg bg-(--color-bg) p-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-semibold text-(--color-text)">Screenshots</span>
        <span className="text-xs text-(--color-text-secondary)">
          {shots.length} of {max}
        </span>
      </div>
      {hint && <p className="text-xs text-(--color-text-secondary)">{hint}</p>}
      <FilePickerButton
        label={full ? "Limit reached" : shots.length > 0 ? "Add more screenshots" : "Choose screenshots"}
        ariaLabel={`Upload screenshots of ${accountLabel}`}
        accept="image/png,image/jpeg,image/webp"
        multiple
        disabled={uploader.disabled || full}
        onFiles={(files) => void uploader.uploadTagged(kind, id, files, max)}
      />
      {shots.length > 0 && (
        <ul className="flex flex-col gap-1 text-xs text-(--color-text-secondary)">
          {shots.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3">
              <span className="truncate">✓ {a.file_name}</span>
              <button
                type="button"
                disabled={uploader.busy !== null}
                onClick={() => void uploader.remove([a.id])}
                className="shrink-0 font-medium text-(--color-danger) hover:underline disabled:opacity-50"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {uploader.busy && <span className="text-xs text-(--color-text-secondary)">{uploader.busy}</span>}
      {uploader.error && <span className="text-xs text-(--color-danger)">{uploader.error}</span>}
    </div>
  );
}
