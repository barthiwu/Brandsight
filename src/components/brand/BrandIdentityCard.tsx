"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { DEFAULT_ACCENT } from "@/lib/brand/color";
import {
  confirmBrandLogoAction,
  removeBrandLogoAction,
  requestBrandLogoUploadAction,
  saveBrandAccentAction,
} from "@/lib/actions/brandIdentity";

// Matches STORAGE_BUCKET_NAME / the bucket created in supabase/migrations/0006_storage.sql.
const BUCKET = "brand-assets";
const MAX_BYTES = 2 * 1024 * 1024;
const ACCEPT = "image/png,image/jpeg,image/webp";

interface BrandIdentityCardProps {
  brandId: string;
  /** Short-lived signed link to the stored logo, or null when there is none. */
  logoUrl: string | null;
  logoSource: "upload" | "website" | "none" | null;
  accentColor: string | null;
  accentManual: boolean;
}

export function BrandIdentityCard({ brandId, logoUrl, logoSource, accentColor, accentManual }: BrandIdentityCardProps) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [color, setColor] = useState(accentColor ?? DEFAULT_ACCENT);

  async function run(label: string, task: () => Promise<{ ok: boolean; error?: string; message?: string }>) {
    setBusy(label);
    setError(null);
    setNotice(null);
    try {
      const result = await task();
      if (!result.ok) setError(result.error ?? "Something went wrong.");
      else {
        setNotice(result.message ?? "Saved.");
        router.refresh();
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (!ACCEPT.split(",").includes(file.type)) return setError("Use a PNG, JPG or WebP image.");
    if (file.size > MAX_BYTES) return setError("The logo must be 2 MB or smaller.");

    await run("Uploading logo…", async () => {
      const ticket = await requestBrandLogoUploadAction(brandId, file.name, file.type, file.size);
      if (!ticket.ok || !ticket.path || !ticket.token) return { ok: false, error: ticket.error };
      const supabase = createClient();
      const { error: uploadError } = await supabase.storage.from(BUCKET).uploadToSignedUrl(ticket.path, ticket.token, file);
      if (uploadError) return { ok: false, error: "Could not upload the logo." };
      return confirmBrandLogoAction(brandId, ticket.path);
    });
    if (fileRef.current) fileRef.current.value = "";
  }

  const sourceNote =
    logoSource === "upload"
      ? "Uploaded by you."
      : logoSource === "website"
        ? "Found automatically on your website."
        : logoSource === "none"
          ? "No logo. Upload one to use it."
          : "No logo yet. If your business has a website, BrandSight looks for its icon when you run an audit.";

  return (
    <div className="flex flex-col gap-5">
      {error && <Alert tone="error">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      <p className="text-sm text-(--color-text-secondary)">
        Your logo and colour appear on the cover and headings of this brand&apos;s PDF report, so the report is clearly
        yours. Both are optional.
      </p>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div className="flex flex-col gap-3">
          <p className="text-sm font-medium text-(--color-text)">Logo</p>
          <div className="flex h-28 items-center justify-center rounded-lg border border-(--color-border) bg-white p-3">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed storage link, not a static asset
              <img src={logoUrl} alt="Your logo" className="max-h-full max-w-full object-contain" />
            ) : (
              <span className="text-xs text-slate-500">No logo</span>
            )}
          </div>
          <p className="text-xs text-(--color-text-secondary)">{sourceNote} PNG, JPG or WebP, up to 2 MB.</p>
          <div className="flex flex-wrap gap-2">
            <input ref={fileRef} type="file" accept={ACCEPT} className="sr-only" id="brand-logo-file" onChange={(e) => onFile(e.target.files?.[0])} />
            <Button type="button" variant="secondary" size="sm" isLoading={busy === "Uploading logo…"} onClick={() => fileRef.current?.click()} disabled={busy !== null}>
              {logoUrl ? "Replace logo" : "Upload logo"}
            </Button>
            {logoUrl && (
              <Button type="button" variant="ghost" size="sm" disabled={busy !== null} onClick={() => run("Removing…", () => removeBrandLogoAction(brandId))}>
                Remove logo
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <p className="text-sm font-medium text-(--color-text)">Report colour</p>
          <div className="flex items-center gap-3">
            <input
              type="color"
              aria-label="Report colour"
              value={color}
              onChange={(e) => setColor(e.target.value.toUpperCase())}
              className="h-11 w-16 cursor-pointer rounded-md border border-(--color-border) bg-transparent p-1"
            />
            <span className="font-mono text-sm text-(--color-text)">{color}</span>
          </div>
          <p className="text-xs text-(--color-text-secondary)">
            {accentManual
              ? "You chose this colour."
              : accentColor
                ? "Picked automatically from your logo or website."
                : "No colour yet, so reports use BrandSight blue."}{" "}
            Pale colours are darkened where needed so text stays readable.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" size="sm" disabled={busy !== null} isLoading={busy === "Saving colour…"} onClick={() => run("Saving colour…", () => saveBrandAccentAction(brandId, color))}>
              Save colour
            </Button>
            {(accentManual || accentColor) && (
              <Button type="button" variant="ghost" size="sm" disabled={busy !== null} onClick={() => run("Resetting…", () => saveBrandAccentAction(brandId, null))}>
                Use automatic colour
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
