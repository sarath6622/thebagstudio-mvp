import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/cron-auth";
import { reconcilePayments } from "@/lib/reconcile";
import { catchUpTaxDocuments } from "@/lib/invoices";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily payment check (D-058; schedule in vercel.json), then any missing tax invoices / credit notes (D-082),
 * which may follow from refunds the check settled. Same CRON_SECRET guard as the other cron jobs.
 */
export async function GET(req: Request) {
  if (!isCronRequest(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const run = await reconcilePayments({ trigger: "cron" });
  const tax = await catchUpTaxDocuments();
  return NextResponse.json(
    { checked: run.checked, fixed: run.fixed, issues: run.issues, error: run.error, invoices: tax.invoices, creditNotes: tax.creditNotes, invoiceProblems: tax.problems.length },
    { status: run.error ? 500 : 200 },
  );
}
