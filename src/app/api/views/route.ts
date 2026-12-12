import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/auth";
import { recordView } from "@/lib/history";
import { hitLimit, requestIp } from "@/lib/limits";
import { ensureVisitorId } from "@/lib/visitor";

/**
 * POST /api/views { slug } → 204 (D-081). Sent by the product page once it's shown (components/ViewLog.tsx),
 * with sendBeacon, so the body is read as text. Feeds "Recently viewed" and personal ranking.
 */
const Body = z.object({ slug: z.string().min(1).max(120) });

export async function POST(req: Request) {
  let slug: string;
  try {
    slug = Body.parse(JSON.parse((await req.text()).slice(0, 500))).slug;
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const limit = await hitLimit("views", await requestIp(req.headers));
  if (!limit.ok) return new NextResponse(null, { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } });

  const [visitorId, user] = await Promise.all([ensureVisitorId(), getUser()]);
  await recordView(slug, visitorId, user?.id ?? null);
  return new NextResponse(null, { status: 204 });
}
