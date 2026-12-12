import { NextResponse } from "next/server";
import { lookupPincode } from "@/lib/pincode";
import { hitLimit, requestIp } from "@/lib/limits";

/**
 * GET /api/pincode/688004 → { city: "Alappuzha", state: "Kerala" }, or 404. Used by checkout to fill city/state.
 * Answers are cached by the CDN for 30 days, so only uncached PINs run this; those are limited per connection
 * (D-069) because each may call India Post. Checkout works without it (the customer types city/state).
 */
export async function GET(req: Request, { params }: { params: Promise<{ pin: string }> }) {
  const { pin } = await params;
  if (!/^\d{6}$/.test(pin)) return NextResponse.json({ error: "Unknown PIN code" }, { status: 404 });
  const limit = await hitLimit("pincode", await requestIp(req.headers));
  if (!limit.ok) return NextResponse.json({ error: "Too many lookups" }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } });
  const info = await lookupPincode(pin);
  if (!info) return NextResponse.json({ error: "Unknown PIN code" }, { status: 404 });
  return NextResponse.json(info, { headers: { "Cache-Control": "public, max-age=86400, s-maxage=2592000" } });
}
