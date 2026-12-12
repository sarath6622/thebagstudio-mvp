import { NextResponse } from "next/server";
import { historyOwner, recentSearches } from "@/lib/history";
import { hitLimit, requestIp } from "@/lib/limits";

/**
 * GET /api/search/recent → { searches } (D-084): the caller's own recent searches for the empty search box.
 * Personal, so never cached (unlike /api/search/suggest, which is the same for everyone).
 */
export async function GET(req: Request) {
  const noStore = { "Cache-Control": "private, no-store" };
  const limit = await hitLimit("history", await requestIp(req.headers));
  if (!limit.ok) return NextResponse.json({ searches: [] }, { headers: noStore });
  return NextResponse.json({ searches: await recentSearches(await historyOwner()) }, { headers: noStore });
}
