import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { exportMyData } from "@/lib/my-data";
import { hitLimit, tryAgainIn } from "@/lib/limits";
import { todayIST } from "@/lib/dates";

/** "Download my data" (P5.1, D-081): the signed-in customer's own data as a JSON file. Never anyone else's.
 * Reading the session cookie makes this dynamic; no force-dynamic (cache-guard.test.ts). */
export async function GET() {
  const user = await requireUser("/account");
  const limit = await hitLimit("myData", user.id);
  if (!limit.ok) return new NextResponse(`Too many downloads today. ${tryAgainIn(limit)}`, { status: 429, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const data = await exportMyData(user.id);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="the-bag-studio-my-data-${todayIST()}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
