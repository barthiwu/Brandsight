/** Small layout helpers for placing a brand logo in the PDF. Pure, so they are unit tested directly. */

export interface LogoImage {
  /** A PNG (every stored logo is normalised to PNG). */
  data: Buffer;
  width: number;
  height: number;
}

/** Reads the pixel size from a PNG header, or null if the bytes are not a PNG. */
export function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24) return null;
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < 8; i += 1) if (bytes[i] !== sig[i]) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

/** Scales (width, height) to fit inside a box, keeping the aspect ratio. Never enlarges past the box. */
export function fitInside(width: number, height: number, maxWidth: number, maxHeight: number): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: maxWidth, height: maxHeight };
  const scale = Math.min(maxWidth / width, maxHeight / height);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Up to two capital letters from a business name, for the stand-in mark used when there is no logo. */
export function brandInitials(name: string): string {
  const words = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "B";
  const letters = words.length === 1 ? [...words[0]].slice(0, 2) : [words[0][0], words[1][0]];
  // Helvetica (the PDF font) only has Latin letters; fall back to the first Latin one, or "B".
  const latin = letters.join("").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return latin || "B";
}
