import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/cron-auth";
import { reconcilePayments } from "@/lib/reconcile";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Daily payment check (D-058; schedule in vercel.json). Same CRON_SECRET guard as the other cron jobs. */
export async function GET(req: Request) {
  if (!isCronRequest(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const run = await reconcilePayments({ trigger: "cron" });
  return NextResponse.json({ checked: run.checked, fixed: run.fixed, issues: run.issues, error: run.error }, { status: run.error ? 500 : 200 });
}
