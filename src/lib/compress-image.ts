/**
 * Browser-side image shrink before upload. Phone photos are often 3–8 MB;
 * Vercel functions reject request bodies over 4.5 MB, and smaller images load
 * faster on mobile. Resizes to max 1600px on the long edge and re-encodes as JPEG.
 * GIFs and already-small files are passed through unchanged.
 */
const MAX_EDGE = 1600;
const QUALITY = 0.82;
const SKIP_BELOW = 300 * 1024;

export async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif" || file.size < SKIP_BELOW) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", QUALITY));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file; // e.g. HEIC the browser can't decode: send as-is, server validates type
  }
}

export const compressImages = (files: File[]) => Promise.all(files.map(compressImage));
