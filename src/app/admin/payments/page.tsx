import Link from "next/link";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { ISSUE_LABEL, type IssueKind } from "@/lib/reconcile";
import { PageHeader, Pill, Table, TableCard, EmptyRow } from "@/components/admin/table/ui";
import { CheckNowButton, ResolveIssueButton } from "@/components/admin/PaymentCheck";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "Payment issues" };

const when = (d: Date) => d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/**
 * Payment issues (D-058): what the daily payment check found. Open ones need the shop; resolved ones are
 * kept for the record (including missed payments the check recorded by itself).
 */
export default async function PaymentIssuesPage() {
  await requireAdmin(); // layouts don't re-run on client navigation: every admin page checks for itself
  const [open, resolved, runs] = await Promise.all([
    db.paymentIssue.findMany({ where: { status: "open" }, orderBy: { createdAt: "desc" }, take: 100 }),
    db.paymentIssue.findMany({ where: { status: "resolved" }, orderBy: { resolvedAt: "desc" }, take: 20 }),
    db.reconciliationRun.findMany({ orderBy: { startedAt: "desc" }, take: 5 }),
  ]);
  const orderIds = [...new Set([...open, ...resolved].map((i) => i.orderId).filter(Boolean) as string[])];
  const orders = new Map((await db.order.findMany({ where: { id: { in: orderIds } }, select: { id: true, number: true } })).map((o) => [o.id, o.number]));
  const last = runs[0];

  const rows = (list: typeof open, isOpen: boolean) =>
    list.map((i) => (
      <tr key={i.id}>
        <td className="whitespace-nowrap text-xs text-muted">{when(isOpen ? i.createdAt : (i.resolvedAt ?? i.createdAt))}</td>
        <td>
          <Pill tone={isOpen ? (i.kind === "missed_payment" ? "good" : "bad") : i.kind === "missed_payment" ? "good" : "neutral"}>{ISSUE_LABEL[i.kind as IssueKind] ?? i.kind}</Pill>
        </td>
        <td className="max-w-xl">
          <p className="text-sm">{i.message}</p>
          <p className="text-xs text-muted font-mono">{i.providerRef}</p>
          {!isOpen && i.resolvedNote && <p className="text-xs text-muted mt-0.5">Resolved: {i.resolvedNote}</p>}
        </td>
        <td className="whitespace-nowrap">
          {i.orderId ? <Link href={`/admin/orders/${i.orderId}`} className="font-medium hover:underline">{orders.get(i.orderId) ?? "Order"}</Link> : <span className="text-muted">—</span>}
        </td>
        <td className="text-right tabular-nums whitespace-nowrap">{i.amount != null ? formatINR(i.amount) : "—"}</td>
        <td className="text-right">{isOpen && <ResolveIssueButton id={i.id} />}</td>
      </tr>
    ));

  return (
    <>
      <PageHeader
        title="Payment issues"
        description={
          last
            ? `Every day the store compares Razorpay's payments with its own records. Last check: ${when(last.startedAt)}${last.error ? " (failed)" : ` · ${last.checked} payments checked`}.`
            : "Every day the store compares Razorpay's payments with its own records. No check has run yet."
        }
        actions={<CheckNowButton />}
      />
      {last?.error && <p className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">The last check failed: {last.error}</p>}

      <h2 className="font-semibold mb-2">To look at{open.length ? ` (${open.length})` : ""}</h2>
      <TableCard className="mb-6">
        <Table>
          <thead>
            <tr><th>Found</th><th>What</th><th>Details</th><th>Order</th><th className="text-right">Amount</th><th /></tr>
          </thead>
          <tbody>{open.length ? rows(open, true) : <EmptyRow cols={6}>Nothing to look at. Razorpay and the store agree.</EmptyRow>}</tbody>
        </Table>
      </TableCard>

      <h2 className="font-semibold mb-2">Recently resolved</h2>
      <TableCard className="mb-6">
        <Table>
          <thead>
            <tr><th>Resolved</th><th>What</th><th>Details</th><th>Order</th><th className="text-right">Amount</th><th /></tr>
          </thead>
          <tbody>{resolved.length ? rows(resolved, false) : <EmptyRow cols={6}>None yet.</EmptyRow>}</tbody>
        </Table>
      </TableCard>

      <h2 className="font-semibold mb-2">Recent checks</h2>
      <TableCard>
        <Table>
          <thead>
            <tr><th>Started</th><th>How</th><th className="text-right">Payments checked</th><th className="text-right">Fixed</th><th className="text-right">New issues</th><th>Result</th></tr>
          </thead>
          <tbody>
            {runs.length ? (
              runs.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap">{when(r.startedAt)}</td>
                  <td>{r.trigger === "cron" ? "Daily" : "Check now"}</td>
                  <td className="text-right tabular-nums">{r.checked}</td>
                  <td className="text-right tabular-nums">{r.fixed}</td>
                  <td className="text-right tabular-nums">{r.issues}</td>
                  <td className="text-sm">{r.error ? <span className="text-red-700">Failed: {r.error}</span> : r.finishedAt ? "OK" : "Running…"}</td>
                </tr>
              ))
            ) : (
              <EmptyRow cols={6}>No checks yet.</EmptyRow>
            )}
          </tbody>
        </Table>
      </TableCard>
    </>
  );
}
