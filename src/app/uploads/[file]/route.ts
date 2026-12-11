import { readFile } from "fs/promises";
import path from "path";
import { UPLOAD_DIR } from "@/lib/uploads";

const MIME: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

/**
 * Local development only: photos saved to ./uploads when Vercel Blob isn't configured. Wherever Blob is set up
 * (QA, production) this answers 404, so user uploads are never served from the shop's own domain (D-067).
 * jpg/png/gif are older local files from before v0.15 (new uploads are always .webp).
 */
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  if (process.env.BLOB_READ_WRITE_TOKEN) return new Response("Not found", { status: 404 });
  const { file } = await params;
  if (!/^[\w-]+\.(jpg|png|webp|gif)$/.test(file)) return new Response("Not found", { status: 404 });
  try {
    const data = await readFile(path.join(UPLOAD_DIR, file));
    return new Response(data, {
      headers: {
        "Content-Type": MIME[file.split(".").pop()!],
        "Cache-Control": "public, max-age=31536000, immutable",
        // Even opened directly, an upload can't run anything or reach the shop's pages.
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
