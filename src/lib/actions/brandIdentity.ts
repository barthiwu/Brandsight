"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { RATE_LIMITS } from "@/lib/security/rateLimit";
import { checkUsageRateLimit } from "@/lib/security/usagePolicy";
import { normalizeHex } from "@/lib/brand/color";
import { MAX_LOGO_INPUT_BYTES, MIN_LOGO_SIDE_PX, isLogoLargeEnough, normalizeLogo } from "@/lib/brand/logoImage";
import { LOGO_BUCKET, downloadLogo, logoFolder, removeStoredFile, storeLogoPng } from "@/lib/brand/identityStore";

const ALLOWED_LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];

export interface IdentityResult {
  ok: boolean;
  error?: string;
  message?: string;
}

export interface LogoUploadTicket extends IdentityResult {
  path?: string;
  token?: string;
}

async function requireOwner(brandId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, brand: null };
  const { data: brand } = await supabase
    .from("brands")
    .select("id, owner_id, logo_path, logo_source, accent_color, accent_manual")
    .eq("id", brandId)
    .eq("owner_id", user.id)
    .maybeSingle();
  return { supabase, user, brand };
}

/**
 * Step 1 of a logo upload: hands the browser a short-lived signed link to
 * put the file straight into storage (the file never passes through this
 * server). The file is only trusted after step 2 re-checks it.
 */
export async function requestBrandLogoUploadAction(
  brandId: string,
  fileName: string,
  mimeType: string,
  fileSize: number
): Promise<LogoUploadTicket> {
  if (!ALLOWED_LOGO_TYPES.includes(mimeType)) return { ok: false, error: "Use a PNG, JPG or WebP image." };
  if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > MAX_LOGO_INPUT_BYTES) {
    return { ok: false, error: "The logo must be 2 MB or smaller." };
  }

  const { supabase, user, brand } = await requireOwner(brandId);
  if (!user) return { ok: false, error: "Not signed in." };
  if (!brand) return { ok: false, error: "Brand not found." };

  const rl = await checkUsageRateLimit(user, `logo-upload:${user.id}`, RATE_LIMITS.assetUpload);
  if (!rl.allowed) return { ok: false, error: "Too many uploads. Please try again later." };

  const safeName = fileName.replace(/[^a-zA-Z0-9_.-]/g, "_").slice(0, 80);
  const path = `${logoFolder(user.id, brandId)}/incoming-${randomUUID()}-${safeName}`;
  const { data: signed, error } = await supabase.storage.from(LOGO_BUCKET).createSignedUploadUrl(path);
  if (error || !signed) return { ok: false, error: "Could not prepare the upload." };
  return { ok: true, path: signed.path, token: signed.token };
}

/**
 * Step 2: checks what actually arrived (real file type, real size,
 * decodable), converts it to a clean PNG, saves it as the brand's logo and
 * reads its colour.
 */
export async function confirmBrandLogoAction(brandId: string, incomingPath: string): Promise<IdentityResult> {
  const { user, brand } = await requireOwner(brandId);
  if (!user) return { ok: false, error: "Not signed in." };
  if (!brand) return { ok: false, error: "Brand not found." };

  // Only a file that was uploaded for this brand, by this user, in this step.
  const prefix = `${logoFolder(user.id, brandId)}/incoming-`;
  if (!incomingPath.startsWith(prefix) || incomingPath.includes("..")) return { ok: false, error: "Invalid upload." };

  const admin = createAdminClient();
  const bytes = await downloadLogo(admin, incomingPath);
  await removeStoredFile(admin, incomingPath);
  if (!bytes) return { ok: false, error: "The upload did not arrive. Please try again." };

  const logo = await normalizeLogo(bytes);
  if (!logo) return { ok: false, error: "That file could not be read as a PNG, JPG or WebP image." };
  if (!isLogoLargeEnough(logo)) {
    return { ok: false, error: `The logo is too small. Use an image at least ${MIN_LOGO_SIDE_PX} pixels on its shorter side.` };
  }

  const path = await storeLogoPng(admin, user.id, brandId, logo.png);
  if (!path) return { ok: false, error: "Could not save the logo." };
  if (brand.logo_path) await removeStoredFile(admin, brand.logo_path);

  const update: { logo_path: string; logo_source: "upload"; accent_color?: string } = { logo_path: path, logo_source: "upload" };
  if (!brand.accent_manual && logo.accent) update.accent_color = logo.accent;
  const { error } = await admin.from("brands").update(update).eq("id", brandId);
  if (error) return { ok: false, error: "Could not save the logo." };

  revalidatePath(`/brands/${brandId}`);
  return { ok: true, message: "Logo saved." };
}

/** Removes the logo for good: it will not be auto-detected from the website again. */
export async function removeBrandLogoAction(brandId: string): Promise<IdentityResult> {
  const { user, brand } = await requireOwner(brandId);
  if (!user) return { ok: false, error: "Not signed in." };
  if (!brand) return { ok: false, error: "Brand not found." };

  const admin = createAdminClient();
  await removeStoredFile(admin, brand.logo_path);
  const { error } = await admin.from("brands").update({ logo_path: null, logo_source: "none" }).eq("id", brandId);
  if (error) return { ok: false, error: "Could not remove the logo." };

  revalidatePath(`/brands/${brandId}`);
  return { ok: true, message: "Logo removed." };
}

/**
 * Sets the report colour by hand, or (with null) goes back to automatic:
 * the colour is then read from the logo again, or left empty so the next
 * audit can detect it from the website.
 */
export async function saveBrandAccentAction(brandId: string, color: string | null): Promise<IdentityResult> {
  const { user, brand } = await requireOwner(brandId);
  if (!user) return { ok: false, error: "Not signed in." };
  if (!brand) return { ok: false, error: "Brand not found." };

  const admin = createAdminClient();

  if (color !== null) {
    const hex = normalizeHex(color);
    if (!hex) return { ok: false, error: "That is not a valid colour." };
    const { error } = await admin.from("brands").update({ accent_color: hex, accent_manual: true }).eq("id", brandId);
    if (error) return { ok: false, error: "Could not save the colour." };
    revalidatePath(`/brands/${brandId}`);
    return { ok: true, message: "Colour saved." };
  }

  let auto: string | null = null;
  const bytes = await downloadLogo(admin, brand.logo_path);
  if (bytes) auto = (await normalizeLogo(bytes))?.accent ?? null;
  const { error } = await admin
    .from("brands")
    .update({ accent_color: auto, accent_manual: false, identity_checked_at: null })
    .eq("id", brandId);
  if (error) return { ok: false, error: "Could not reset the colour." };
  revalidatePath(`/brands/${brandId}`);
  return { ok: true, message: "Colour set to automatic." };
}
