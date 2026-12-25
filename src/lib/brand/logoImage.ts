import "server-only";
import sharp from "sharp";
import { sniffAssetMimeType } from "@/lib/validation/fileSignature";
import { dominantAccentFromPixels } from "./color";

/**
 * Turns an uploaded or downloaded logo into one safe, predictable PNG for
 * the report, and reads its main colour.
 *
 * Only PNG, JPEG and WebP are accepted, judged by the file's real bytes
 * (never its name or declared type). SVG is deliberately not accepted: the
 * PDF library cannot draw it and an SVG can carry scripts and external
 * references. Every input is decoded and re-encoded, so nothing from the
 * original file (metadata, embedded data) reaches the report.
 */

export const MAX_LOGO_INPUT_BYTES = 2 * 1024 * 1024;
/** A logo smaller than this looks blurry on a printed cover. */
export const MIN_LOGO_SIDE_PX = 96;
const MAX_INPUT_PIXELS = 36_000_000;
const OUTPUT_MAX_SIDE = 600;

export interface NormalizedLogo {
  png: Buffer;
  width: number;
  height: number;
  /** Most prominent brand colour in the logo (#RRGGBB), or null for a black-and-white logo. */
  accent: string | null;
}

export function isLogoLargeEnough(logo: Pick<NormalizedLogo, "width" | "height">): boolean {
  return Math.min(logo.width, logo.height) >= MIN_LOGO_SIDE_PX;
}

/** Returns null for anything that is not a usable PNG/JPEG/WebP image. Never throws. */
export async function normalizeLogo(input: Buffer | Uint8Array): Promise<NormalizedLogo | null> {
  const bytes = Buffer.from(input);
  if (bytes.length === 0 || bytes.length > MAX_LOGO_INPUT_BYTES) return null;
  const mime = sniffAssetMimeType(bytes);
  if (mime !== "image/png" && mime !== "image/jpeg" && mime !== "image/webp") return null;

  try {
    const opts = { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" as const };
    // Apply the EXIF rotation, then cut the empty margin so the logo fills its box.
    const oriented = await sharp(bytes, opts).rotate().toBuffer();
    let working = oriented;
    try {
      working = await sharp(oriented, opts).trim({ threshold: 12 }).toBuffer();
    } catch {
      // A blank or uniform image cannot be trimmed; keep it as it is.
    }

    const resized = await sharp(working, opts)
      .resize({ width: OUTPUT_MAX_SIDE, height: OUTPUT_MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .png({ compressionLevel: 9 })
      .toBuffer({ resolveWithObject: true });

    const sample = await sharp(resized.data)
      .resize({ width: 48, height: 48, fit: "inside" })
      .ensureAlpha()
      .raw()
      .toBuffer();

    return {
      png: resized.data,
      width: resized.info.width,
      height: resized.info.height,
      accent: dominantAccentFromPixels(sample, 4),
    };
  } catch {
    return null;
  }
}
