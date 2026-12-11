import sharp from "sharp";

/**
 * Upload hardening (D-067, plan P2.8). Every uploaded photo is:
 * 1. checked by its first bytes ("magic bytes"): only real JPEG, PNG or WebP files, whatever the name or the
 *    browser-reported type says;
 * 2. decoded and re-encoded by sharp to a fresh WebP: turned upright, at most 2000 px, and with all metadata
 *    dropped (EXIF, GPS location, camera serials, embedded comments). Re-encoding also destroys anything
 *    hidden in the file (a "polyglot" that is both an image and a script/HTML page).
 * Kept apart from uploads.ts (server-only, storage) so it can be unit-tested.
 */

export type ImageKind = "jpeg" | "png" | "webp";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // matches the server action body limit (next.config.ts)
const MAX_INPUT_PIXELS = 40_000_000; // ~ 7700×5200; stops "decompression bomb" images
const MAX_SIDE = 2000;

export class UploadError extends Error {}

/** The real image type from the file's first bytes, or null. */
export function sniffImageType(b: Uint8Array): ImageKind | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return "png";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP") return "webp";
  return null;
}
const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));

/** Checks one upload and returns it re-encoded as WebP. Throws UploadError with a message for the user. */
export async function processImage(input: Uint8Array): Promise<Buffer> {
  if (input.byteLength > MAX_UPLOAD_BYTES) throw new UploadError("Each photo must be under 4 MB.");
  if (!sniffImageType(input)) throw new UploadError("Please use a JPG, PNG or WebP photo.");
  try {
    return await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error", animated: false })
      .rotate() // apply the camera's orientation before the EXIF that carries it is dropped
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer(); // sharp writes no metadata unless asked (withMetadata/keepExif)
  } catch {
    throw new UploadError("That photo couldn't be read. Try another one.");
  }
}
