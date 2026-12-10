import { NextResponse } from "next/server";
import { expireStaleOrders } from "@/lib/order-expiry";
import { isCronRequest } from "@/lib/cron-auth";
import { pruneSessions } from "@/lib/auth";
import { pruneRateLimits } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Vercel Cron backstop for expiring unpaid orders (D-050; schedule in vercel.json).
 * Vercel sends `Authorization: Bearer $CRON_SECRET`. Without CRON_SECRET set, every call is refused.
 */
export async function GET(req: Request) {
  if (!isCronRequest(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let expired = 0;
  for (let batch = 0; batch < 10; batch++) {
    const r = await expireStaleOrders();
    expired += r.expired;
    if (!r.more) break;
  }
  // Housekeeping: sessions that ended over a week ago (D-059).
  const sessionsPruned = await pruneSessions();
  const rateLimitsPruned = await pruneRateLimits();
  return NextResponse.json({ expired, sessionsPruned, rateLimitsPruned });
}
