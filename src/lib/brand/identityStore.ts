import "server-only";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { discoverSiteIdentity } from "./siteIdentity";

/**
 * Storage and automatic detection for a brand's logo and accent colour.
 * Logos are kept (as normalised PNGs) in the same private bucket as the
 * other brand assets, under the owner's own folder, and are only ever
 * read through the owner's session or a short-lived signed link.
 */

export const LOGO_BUCKET = process.env.STORAGE_BUCKET_NAME ?? "brand-assets";
/** How long before the brand's website is checked again for a logo. */
const RECHECK_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

type AdminClient = ReturnType<typeof createAdminClient>;

export function logoFolder(ownerId: string, brandId: string): string {
  return `${ownerId}/brand-logos/${brandId}`;
}

export async function storeLogoPng(admin: AdminClient, ownerId: string, brandId: string, png: Buffer): Promise<string | null> {
  const path = `${logoFolder(ownerId, brandId)}/${randomUUID()}.png`;
  const { error } = await admin.storage.from(LOGO_BUCKET).upload(path, png, { contentType: "image/png", upsert: false });
  return error ? null : path;
}

export async function removeStoredFile(admin: AdminClient, path: string | null | undefined): Promise<void> {
  if (!path) return;
  await admin.storage.from(LOGO_BUCKET).remove([path]);
}

/**
 * Finds a logo and colour on the brand's own website and saves them, unless
 * the owner already chose their own (an uploaded logo, or a manual colour).
 * Runs alongside an audit. It NEVER throws: identity is decoration, and a
 * failure here must not touch the audit.
 */
export async function resolveBrandIdentity(brandId: string): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data: brand } = await admin
      .from("brands")
      .select("id, owner_id, website_url, logo_path, logo_source, accent_manual, identity_checked_at")
      .eq("id", brandId)
      .maybeSingle();
    if (!brand) return;

    // The owner's own upload, or their choice to have no logo, is final.
    if (brand.logo_source === "upload" || brand.logo_source === "none") return;
    if (!brand.website_url?.trim()) return;
    if (brand.identity_checked_at && Date.now() - new Date(brand.identity_checked_at).getTime() < RECHECK_AFTER_MS) return;

    const found = await discoverSiteIdentity(brand.website_url);

    const update: {
      identity_checked_at: string;
      logo_path?: string;
      logo_source?: "website";
      accent_color?: string;
    } = { identity_checked_at: new Date().toISOString() };

    if (found.logo) {
      const path = await storeLogoPng(admin, brand.owner_id, brand.id, found.logo.png);
      if (path) {
        update.logo_path = path;
        update.logo_source = "website";
        if (brand.logo_path) await removeStoredFile(admin, brand.logo_path);
      }
    }
    if (found.accent && !brand.accent_manual) update.accent_color = found.accent;

    await admin.from("brands").update(update).eq("id", brand.id);
  } catch (err) {
    console.warn(`[brand-identity] could not resolve identity for brand ${brandId}:`, err instanceof Error ? err.message : err);
  }
}

/** Reads a stored logo's bytes, or null if it is missing. */
export async function downloadLogo(
  client: { storage: { from: (bucket: string) => { download: (path: string) => Promise<{ data: Blob | null; error: unknown }> } } },
  path: string | null | undefined
): Promise<Buffer | null> {
  if (!path) return null;
  try {
    const { data, error } = await client.storage.from(LOGO_BUCKET).download(path);
    if (error || !data) return null;
    return Buffer.from(await data.arrayBuffer());
  } catch {
    return null;
  }
}
