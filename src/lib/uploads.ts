import "server-only";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { randomBytes } from "crypto";

/**
 * Local-disk image storage (served by /uploads/[file]).
 * Swap for S3 / Cloudinary / R2 in production — keep the same signature.
 */
export const UPLOAD_DIR = path.join(process.cwd(), "uploads");
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export async function saveImages(files: File[], max = 6): Promise<string[]> {
  const valid = files.filter((f) => f && f.size > 0).slice(0, max);
  if (!valid.length) return [];
  await mkdir(UPLOAD_DIR, { recursive: true });
  const urls: string[] = [];
  for (const file of valid) {
    const ext = TYPES[file.type];
    if (!ext) throw new Error(`Unsupported image type: ${file.type || "unknown"}`);
    if (file.size > MAX_BYTES) throw new Error("Each image must be under 5 MB");
    const name = `${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;
    await writeFile(path.join(UPLOAD_DIR, name), Buffer.from(await file.arrayBuffer()));
    urls.push(`/uploads/${name}`);
  }
  return urls;
}
