import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { formatINR } from "./money";
import { markOrderPaid } from "./mark-paid";
import { SITE_ID, gateway, type NormalizedPayment } from "./payments";
import { settleRefund } from "./refunds";
import { alert } from "./alerts";
import { log } from "./log";

/**
 * Daily payment check (D-058, plan P1.5). Compares the gateway's payments of the last 48 hours with our
 * records, so nothing depends on a webhook arriving:
 * - captured at the gateway, unknown to us, for one of our orders → recorded now via markOrderPaid (a missed
 *   webhook). Logged as a resolved issue.
 * - captured for a gateway order we don't have, authorized but never captured, or amounts that differ →
 *   an open issue for the shop ("Payment issues" in the admin, dashboard alert).
 * - refunds still "processing" with us after 30 minutes → asks the gateway and settles them.
 * Safe to run any number of times: markOrderPaid and refund settling are idempotent, issues are unique per
 * kind and payment.
 */

export type IssueKind = "missed_payment" | "fix_failed" | "unknown_order" | "not_captured" | "amount_mismatch" | "refunded_unrecorded";

export const ISSUE_LABEL: Record<IssueKind, string> = {
  missed_payment: "Missed payment, recorded",
  fix_failed: "Missed payment, couldn't record",
  unknown_order: "Payment for an unknown order",
  not_captured: "Payment not captured",
  amount_mismatch: "Amounts don't match",
  refunded_unrecorded: "Refunded at Razorpay, never recorded",
};

const AUTHORIZED_GRACE_MS = 30 * 60_000;

export type Decision = { kind: "ok" } | { kind: "record" } | { kind: IssueKind; message: string };

/** What to do about one gateway payment, given what we have. Pure, so it's unit-tested. */
export function decide(
  p: NormalizedPayment,
  ours: { amount: number } | null,
  order: { number: string } | null,
  now: Date,
  site: string = SITE_ID,
): Decision {
  // Taken by another deployment sharing this Razorpay account (e.g. local dev vs QA): not ours to judge.
  if (!ours && !order && p.site && p.site !== site) return { kind: "ok" };
  if (p.status === "captured" || p.status === "refunded") {
    if (ours) {
      return ours.amount === p.amount
        ? { kind: "ok" }
        : { kind: "amount_mismatch", message: `Razorpay has ${formatINR(p.amount)} for ${p.providerPaymentId}; our record says ${formatINR(ours.amount)}.` };
    }
    if (!order) {
      return { kind: "unknown_order", message: `${formatINR(p.amount)} was paid for Razorpay order ${p.providerOrderId}, which isn't one of this store's orders.` };
    }
    // Money came in and went back (refunded in the Razorpay dashboard) without us ever recording it.
    if (p.status === "refunded") {
      return { kind: "refunded_unrecorded", message: `${formatINR(p.amount)} for order ${order.number} was paid and then refunded at Razorpay, but the store never recorded it.` };
    }
    return { kind: "record" };
  }
  if (p.status === "authorized" && (!p.createdAt || now.getTime() - p.createdAt.getTime() > AUTHORIZED_GRACE_MS)) {
    return {
      kind: "not_captured",
      message: `${formatINR(p.amount)}${order ? ` for order ${order.number}` : ""} is authorized but not captured. Check that auto-capture is on in Razorpay; uncaptured payments go back to the customer after a few days.`,
    };
  }
  return { kind: "ok" };
}

async function addIssue(data: { kind: IssueKind; providerRef: string; orderId?: string; amount?: number; message: string; resolved?: boolean }) {
  try {
    await db.paymentIssue.create({
      data: {
        kind: data.kind,
        provider: gateway.name,
        providerRef: data.providerRef,
        orderId: data.orderId,
        amount: data.amount,
        message: data.message,
        ...(data.resolved ? { status: "resolved", resolvedBy: "system", resolvedAt: new Date(), resolvedNote: "Fixed automatically" } : {}),
      },
    });
    return true;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return false; // already on the list
    throw e;
  }
}

export async function reconcilePayments(opts: { trigger: "cron" | "admin"; hours?: number }) {
  const now = new Date();
  const run = await db.reconciliationRun.create({ data: { provider: gateway.name, trigger: opts.trigger } });
  let checked = 0;
  let fixed = 0;
  let issues = 0;
  try {
    const payments = await gateway.listPayments({ from: new Date(now.getTime() - (opts.hours ?? 48) * 3600_000), to: now });
    for (const p of payments) {
      checked++;
      const [ours, order] = await Promise.all([
        db.payment.findUnique({ where: { providerPaymentId: p.providerPaymentId }, select: { amount: true } }),
        p.providerOrderId ? db.order.findUnique({ where: { gatewayOrderId: p.providerOrderId }, select: { id: true, number: true } }) : null,
      ]);
      const d = decide(p, ours, order, now);
      if (d.kind === "ok") continue;
      if (d.kind === "record") {
        try {
          const res = await markOrderPaid({
            orderId: order!.id,
            amount: p.amount,
            source: "gateway",
            provider: gateway.name,
            providerOrderId: p.providerOrderId,
            reference: p.providerPaymentId,
            method: p.method,
          });
          fixed++;
          await addIssue({
            kind: "missed_payment",
            providerRef: p.providerPaymentId,
            orderId: order!.id,
            amount: p.amount,
            resolved: true,
            message: `${formatINR(p.amount)} for order ${order!.number} was paid at Razorpay but the store hadn't heard (missed webhook). ${res.ok ? "Recorded; the order is confirmed." : `Recorded, but the order couldn't take it (${res.message}); a refund was started.`}`,
          });
        } catch (e) {
          if (await addIssue({ kind: "fix_failed", providerRef: p.providerPaymentId, orderId: order!.id, amount: p.amount, message: `${formatINR(p.amount)} for order ${order!.number} was paid at Razorpay but couldn't be recorded: ${e instanceof Error ? e.message : String(e)}` })) issues++;
        }
        continue;
      }
      if (await addIssue({ kind: d.kind, providerRef: p.providerPaymentId, orderId: order?.id, amount: p.amount, message: d.message })) issues++;
    }

    // Refunds whose result we never heard: ask the gateway.
    const stale = await db.refund.findMany({
      where: { status: "pending", providerRefundId: { not: null }, sentAt: { lt: new Date(now.getTime() - 30 * 60_000) }, payment: { provider: gateway.name } },
      select: { providerRefundId: true, payment: { select: { providerPaymentId: true } } },
      take: 200,
    });
    for (const r of stale) {
      const found = (await gateway.listRefunds(r.payment.providerPaymentId!)).find((x) => x.providerRefundId === r.providerRefundId);
      if (!found || found.status === "pending") continue;
      const result = await settleRefund(gateway.name, found);
      if (result === "refund processed" || result === "refund failed") fixed++;
    }

    await db.reconciliationRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), checked, fixed, issues } });
    log.info("payments", "payment check finished", { runId: run.id, trigger: opts.trigger, checked, fixed, issues });
    if (issues) await alert("reconciliation", `The payment check found ${issues} new problem${issues === 1 ? "" : "s"}: see Admin → Payments.`, { runId: run.id, count: issues });
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await alert("reconciliation", "The payment check couldn't run: see Admin → Payments.", { runId: run.id, error });
    await db.reconciliationRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), checked, fixed, issues, error: error.slice(0, 1000) } });
  }
  return db.reconciliationRun.findUniqueOrThrow({ where: { id: run.id } });
}
