import "server-only";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { randomBytes } from "crypto";
import { put } from "@vercel/blob";

/**
 * Image storage.
 * - Production (Vercel): Vercel Blob, enabled when BLOB_READ_WRITE_TOKEN is set.
 *   Vercel's filesystem is read-only/ephemeral, so local disk can't be used there.
 * - Local dev without a token: ./uploads on disk, served by src/app/uploads/[file]/route.ts.
 *
 * Images are already resized/compressed in the browser (src/lib/compress-image.ts)
 * so requests stay under Vercel's 4.5 MB body limit.
 */
export const UPLOAD_DIR = path.join(process.cwd(), "uploads");
const MAX_BYTES = 4 * 1024 * 1024;
const TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export async function saveImages(files: File[], max = 6): Promise<string[]> {
  const valid = files.filter((f) => f && f.size > 0).slice(0, max);
  if (!valid.length) return [];
  for (const file of valid) {
    if (!TYPES[file.type]) throw new Error(`Unsupported image type: ${file.type || "unknown"}`);
    if (file.size > MAX_BYTES) throw new Error("Each image must be under 4 MB");
  }

  const useBlob = !!process.env.BLOB_READ_WRITE_TOKEN;
  if (!useBlob) await mkdir(UPLOAD_DIR, { recursive: true });

  const urls: string[] = [];
  for (const file of valid) {
    const name = `${Date.now()}-${randomBytes(6).toString("hex")}.${TYPES[file.type]}`;
    if (useBlob) {
      const blob = await put(`uploads/${name}`, file, { access: "public", contentType: file.type });
      urls.push(blob.url);
    } else {
      await writeFile(path.join(UPLOAD_DIR, name), Buffer.from(await file.arrayBuffer()));
      urls.push(`/uploads/${name}`);
    }
  }
  return urls;
}
