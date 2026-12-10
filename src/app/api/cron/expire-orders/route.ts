import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { expireStaleOrders } from "@/lib/order-expiry";

export const dynamic = "force-dynamic";

/**
 * Vercel Cron backstop for expiring unpaid orders (D-050; schedule in vercel.json).
 * Vercel sends `Authorization: Bearer $CRON_SECRET`. Without CRON_SECRET set, every call is refused.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  if (!secret || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  let expired = 0;
  for (let batch = 0; batch < 10; batch++) {
    const r = await expireStaleOrders();
    expired += r.expired;
    if (!r.more) break;
  }
  return NextResponse.json({ expired });
}
