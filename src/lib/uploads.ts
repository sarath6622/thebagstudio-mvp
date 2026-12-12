import "server-only";
import { mkdir, unlink, writeFile } from "fs/promises";
import path from "path";
import { randomBytes } from "crypto";
import { del, put } from "@vercel/blob";
import { processImage, UploadError as UploadErrorClass } from "./image-process";
import { log } from "./log";

export { UploadError } from "./image-process";

/**
 * Image storage.
 * - Production (Vercel): Vercel Blob, enabled when BLOB_READ_WRITE_TOKEN is set. Photos are then served from
 *   Blob's own domain, never from the shop's.
 * - Local dev without a token: ./uploads on disk, served by src/app/uploads/[file]/route.ts (which answers 404
 *   whenever Blob is configured).
 *
 * Photos are resized in the browser first (src/lib/compress-image.ts) to keep requests small, but the server
 * trusts nothing from the browser: every file is checked and re-encoded (lib/image-process.ts, D-067).
 */
export const UPLOAD_DIR = path.join(process.cwd(), "uploads");

/** Checks and re-encodes up to `max` photos, then stores them. Nothing is stored if any photo is refused. */
export async function saveImages(files: File[], max = 6): Promise<string[]> {
  const valid = files.filter((f) => f instanceof File && f.size > 0).slice(0, max);
  if (!valid.length) return [];
  const images = await Promise.all(valid.map(async (f) => processImage(new Uint8Array(await f.arrayBuffer()))));

  const useBlob = !!process.env.BLOB_READ_WRITE_TOKEN;
  if (!useBlob) await mkdir(UPLOAD_DIR, { recursive: true });

  const urls: string[] = [];
  for (const data of images) {
    const name = `${randomBytes(16).toString("hex")}.webp`; // random: names reveal nothing and can't be guessed
    if (useBlob) {
      const blob = await put(`uploads/${name}`, data, { access: "public", contentType: "image/webp" });
      urls.push(blob.url);
    } else {
      await writeFile(path.join(UPLOAD_DIR, name), data);
      urls.push(`/uploads/${name}`);
    }
  }
  return urls;
}

/** The message to show for a failed saveImages: ours for a refused photo, a generic one (and a log line) otherwise. */
export function uploadErrorMessage(e: unknown): string {
  if (e instanceof UploadErrorClass) return e.message;
  log.error("uploads", "saving photos failed", {}, e);
  return "Photos couldn't be saved just now. Try again.";
}

const OUR_DISK_FILE = /^\/uploads\/([a-f0-9]{32}\.webp)$/;
const isOurBlob = (u: string) => {
  try {
    const url = new URL(u);
    return url.protocol === "https:" && url.hostname.endsWith(".public.blob.vercel-storage.com") && url.pathname.startsWith("/uploads/");
  } catch {
    return false;
  }
};

/**
 * Deletes photos this shop stored (a deleted account's review photos, P5.1). Anything else (seed images, other
 * hosts) is left alone. Best effort: a failure is logged, never thrown, because the database change already happened.
 */
export async function deleteImages(urls: string[]): Promise<number> {
  const blobs = urls.filter(isOurBlob);
  const files = urls.map((u) => OUR_DISK_FILE.exec(u)?.[1]).filter((f): f is string => !!f);
  try {
    if (blobs.length && process.env.BLOB_READ_WRITE_TOKEN) await del(blobs);
    await Promise.all(files.map((f) => unlink(path.join(UPLOAD_DIR, f)).catch(() => {})));
    return blobs.length + files.length;
  } catch (e) {
    log.error("uploads", "deleting photos failed", { count: blobs.length + files.length }, e);
    return 0;
  }
}
