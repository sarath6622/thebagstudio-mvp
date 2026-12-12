import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp } from "@/lib/client-ip";
import { limitPer } from "@/lib/rate-limit";
import { NO_SUGGESTIONS, suggest, suggestEmpty } from "@/lib/search";
import { MAX_QUERY_LENGTH } from "@/lib/search-text";

/**
 * GET /api/search/suggest?q=cop → { corrected, queries, trending, categories, products } for the search box (D-082).
 * An empty q answers the focused-but-empty box: trending and popular searches (D-083).
 * Public and the same for everyone (nothing personal), so browsers and the CDN may cache it briefly.
 * Limited per IP: each keystroke pause is one request, so the limit is generous; it only stops scripts.
 */
const Query = z.string().max(MAX_QUERY_LENGTH * 2); // not trimmed: a trailing space means the last word is finished

export async function GET(req: Request) {
  const parsed = Query.safeParse(new URL(req.url).searchParams.get("q") ?? "");
  if (!parsed.success) return NextResponse.json({ error: "Search is too long" }, { status: 400 });
  const q = parsed.data;
  if (q.trim().length === 1) return NextResponse.json(NO_SUGGESTIONS);

  const limit = await limitPer("search-suggest:ip", clientIp(req.headers) ?? "unknown", 300, 300);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many searches. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec), "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(q.trim() ? await suggest(q) : await suggestEmpty(), {
    headers: { "Cache-Control": "public, max-age=60, s-maxage=120, stale-while-revalidate=600" },
  });
}
