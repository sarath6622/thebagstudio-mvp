import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/auth";
import { clientIp } from "@/lib/client-ip";
import { limitPer } from "@/lib/rate-limit";
import { logSearch, logSearchClick } from "@/lib/search-log";
import { MAX_QUERY_LENGTH } from "@/lib/search-text";
import { ensureVisitorId } from "@/lib/visitor";

/**
 * POST /api/search/log (D-084), sent by the browser:
 *   { type: "search", q, exact?, source, slug? } → { id }   a search was shown (or a suggested product picked)
 *   { type: "click", id, slug }                  → 204      a product was opened from that search's results
 * Clicks arrive with navigator.sendBeacon (text/plain body), so the body is read as text and parsed here.
 * Visitors are counted with a random id in the httpOnly `tbs_vid` cookie (lib/visitor.ts).
 */

const zSlug = z.string().min(1).max(120);
const Body = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("search"),
    q: z.string().max(MAX_QUERY_LENGTH * 2),
    exact: z.boolean().optional(),
    source: z.enum(["results", "suggest"]),
    slug: zSlug.optional(),
  }),
  z.object({ type: z.literal("click"), id: z.string().min(1).max(64), slug: zSlug }),
]);

export async function POST(req: Request) {
  const text = (await req.text()).slice(0, 2000);
  let parsed: z.infer<typeof Body>;
  try {
    parsed = Body.parse(JSON.parse(text));
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const ip = clientIp(req.headers);
  const limit = await limitPer("search-log:ip", ip ?? "unknown", 120, 600);
  if (!limit.ok) return new NextResponse(null, { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } });

  const visitorId = await ensureVisitorId();

  if (parsed.type === "click") {
    await logSearchClick(parsed.id, parsed.slug, visitorId);
    return new NextResponse(null, { status: 204 });
  }
  const user = await getUser();
  const id = await logSearch(parsed, { visitorId, ip, userId: user?.id ?? null });
  return NextResponse.json({ id }, { headers: { "Cache-Control": "no-store" } });
}
