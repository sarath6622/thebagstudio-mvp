import { NextResponse } from "next/server";
import { lookupPincode } from "@/lib/pincode";

/** GET /api/pincode/688004 → { city: "Alappuzha", state: "Kerala" }, or 404. Used by checkout to fill city/state. */
export async function GET(_: Request, { params }: { params: Promise<{ pin: string }> }) {
  const { pin } = await params;
  const info = await lookupPincode(pin);
  if (!info) return NextResponse.json({ error: "Unknown PIN code" }, { status: 404 });
  return NextResponse.json(info, { headers: { "Cache-Control": "public, max-age=86400, s-maxage=2592000" } });
}
