import "server-only";
import { revalidatePath } from "next/cache";
import { db } from "./db";
import { formatINR } from "./money";
import { logOrderEvent } from "./order-events";
import { DummyGateway, gateway, type NormalizedRefund, type PaymentGateway } from "./payments";
import { RefundError, refundable } from "./ledger";
import { alert } from "./alerts";
import { log } from "./log";
import { issueCreditNotes } from "./invoices";

/**
 * Sending refunds (D-057). A Refund row is created first (ledger.requestRefund), then sent here, outside
 * any transaction. Never sends the same refund twice:
 * - a guarded claim (`sentAt` null → now) lets only one request send a given row;
 * - before sending, the gateway's refunds for the payment are checked for one carrying our row id (a
 *   previous attempt that reached the gateway but whose answer was lost), which is adopted instead.
 * Refunds of cash (COD collected, or a payment the shop confirmed by hand) can't go through a gateway: the
 * shop pays them back itself and records it (`recordManualRefund`).
 */

export const MANUAL_PROVIDERS = ["cod", "manual"];

type SendResult = { ok: true } | { ok: false; error: string };

/** The gateway that took this payment. Test-gateway money is always refundable (it was never real). */
function gatewayFor(provider: string): PaymentGateway | null {
  if (provider === gateway.name) return gateway;
  if (provider === "dummy") return new DummyGateway();
  return null;
}

export async function sendRefund(refundId: string): Promise<SendResult> {
  const r = await db.refund.findUnique({ where: { id: refundId }, include: { payment: true } });
  if (!r) return { ok: false, error: "Refund not found." };
  if (r.status !== "pending" || r.providerRefundId) return { ok: true }; // already sent or settled
  const p = r.payment;
  if (MANUAL_PROVIDERS.includes(p.provider) || !p.providerPaymentId) {
    return { ok: false, error: "This was paid in cash or confirmed by hand: pay it back yourself, then record it." };
  }
  const gw = gatewayFor(p.provider);
  if (!gw) return { ok: false, error: `This payment was made through ${p.provider}, which isn't switched on here.` };

  // Only one request sends a given refund.
  const claim = await db.refund.updateMany({ where: { id: r.id, status: "pending", sentAt: null, providerRefundId: null }, data: { sentAt: new Date(), error: null } });
  if (!claim.count) return { ok: true };

  let res: NormalizedRefund;
  try {
    const earlier = (await gw.listRefunds(p.providerPaymentId)).find((x) => x.ref === r.id && x.status !== "failed");
    res = earlier ?? (await gw.refund(p.providerPaymentId, r.amount, { reason: r.reason, ref: r.id }));
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await alert("refund_failed", `A refund of ${formatINR(r.amount)} couldn't be sent to the gateway; it's on the dashboard's "Refunds to check".`, { refundId: r.id, orderId: p.orderId, paymentId: p.providerPaymentId, error });
    // Unsent: release the claim so it can be retried (the check above stops a double refund if it did reach the gateway).
    await db.refund.update({ where: { id: r.id }, data: { sentAt: null, error: error.slice(0, 500) } });
    return { ok: false, error };
  }

  const status = res.status === "processed" ? "processed" : res.status === "failed" ? "failed" : "pending";
  await db.refund.update({
    where: { id: r.id },
    data: {
      providerRefundId: res.providerRefundId,
      status,
      processedAt: status === "processed" ? new Date() : null,
      error: status === "failed" ? "The gateway couldn't process this refund." : null,
    },
  });
  if (status === "failed") await alert("refund_failed", `The gateway refused a refund of ${formatINR(r.amount)}; retry it from the order's Payment box.`, { refundId: r.id, orderId: p.orderId, paymentId: p.providerPaymentId, gatewayRefundId: res.providerRefundId });
  if (status === "processed") await issueCreditNotes(p.orderId); // GST (D-082); never throws
  await logOrderEvent(db, p.orderId, {
    actor: "system",
    message:
      status === "processed"
        ? `Refund of ${formatINR(r.amount)} processed (${res.providerRefundId}). It reaches the customer in 5–7 working days.`
        : status === "failed"
          ? `Refund of ${formatINR(r.amount)} failed at the gateway (${res.providerRefundId}). Retry it from the Payment box.`
          : `Refund of ${formatINR(r.amount)} sent (${res.providerRefundId}). It reaches the customer in 5–7 working days.`,
  });
  return status === "failed" ? { ok: false, error: "The gateway couldn't process this refund." } : { ok: true };
}

/** Send every unsent gateway refund on an order (after a cancel, or a payment the order couldn't take). Never throws. */
export async function sendPendingRefunds(orderId: string) {
  const rows = await db.refund.findMany({
    where: { status: "pending", sentAt: null, providerRefundId: null, payment: { orderId, provider: { notIn: MANUAL_PROVIDERS } } },
    select: { id: true },
  });
  let sent = 0;
  const errors: string[] = [];
  for (const row of rows) {
    const res = await sendRefund(row.id).catch((e: unknown) => ({ ok: false as const, error: String(e) }));
    if (res.ok) sent++;
    else errors.push(res.error);
  }
  if (rows.length) revalidatePath(`/orders/${orderId}`);
  return { sent, errors };
}

/**
 * The gateway says a refund we sent has finished (webhook, or the daily check asking for it). Found by the
 * gateway's refund id, or by our row id in its notes (when the answer to sending it was lost). A refund
 * made in the Razorpay dashboard has no row: logged. Only moves a pending row.
 */
export async function settleRefund(provider: string, r: NormalizedRefund): Promise<string> {
  if (r.status === "pending") return "refund still processing";
  const row =
    (await db.refund.findUnique({ where: { providerRefundId: r.providerRefundId }, include: { payment: { select: { orderId: true } } } })) ??
    (r.ref ? await db.refund.findUnique({ where: { id: r.ref }, include: { payment: { select: { orderId: true } } } }) : null);
  if (!row) {
    log.warn("payments", "refund wasn't made from the store", { provider, gatewayRefundId: r.providerRefundId, paymentId: r.providerPaymentId });
    return "refund not made from the store";
  }
  // An earlier attempt of a refund that was retried as a new gateway refund: not this row's money.
  if (row.providerRefundId && row.providerRefundId !== r.providerRefundId) return "earlier attempt of a retried refund";
  const status = r.status;
  const res = await db.refund.updateMany({
    where: { id: row.id, status: "pending" },
    data: {
      status,
      providerRefundId: r.providerRefundId,
      processedAt: status === "processed" ? new Date() : null,
      error: status === "failed" ? "The gateway couldn't process this refund." : null,
    },
  });
  if (!res.count) return "refund already updated";
  if (status === "failed") await alert("refund_failed", `The gateway reports a refund of ${formatINR(row.amount)} failed; retry it from the order's Payment box.`, { refundId: row.id, orderId: row.payment.orderId, gatewayRefundId: r.providerRefundId });
  if (status === "processed") await issueCreditNotes(row.payment.orderId); // GST (D-082); never throws
  await logOrderEvent(db, row.payment.orderId, {
    actor: "system",
    message:
      status === "processed"
        ? `Refund of ${formatINR(row.amount)} processed (${r.providerRefundId}). It reaches the customer in 5–7 working days.`
        : `Refund of ${formatINR(row.amount)} failed at the gateway (${r.providerRefundId}). Retry it from the Payment box.`,
  });
  revalidatePath(`/orders/${row.payment.orderId}`);
  return `refund ${status}`;
}

/** A failed refund, tried again as the same row (if what it covers is still refundable). */
export async function retryRefund(refundId: string): Promise<SendResult> {
  const r = await db.refund.findUnique({ where: { id: refundId }, include: { payment: { include: { refunds: true } } } });
  if (!r) return { ok: false, error: "Refund not found." };
  if (r.status === "failed") {
    // It no longer counts towards what's refundable; make sure it still fits.
    if (r.amount > refundable(r.payment)) return { ok: false, error: "Other refunds on this payment already cover this amount." };
    const res = await db.refund.updateMany({
      where: { id: r.id, status: "failed" },
      data: { status: "pending", sentAt: null, providerRefundId: null, error: null },
    });
    if (!res.count) return { ok: true };
  }
  return sendRefund(r.id);
}

/** The shop paid a refund back itself (cash, bank transfer): mark it done, with how. */
export async function recordManualRefund(refundId: string, note: string): Promise<SendResult> {
  const r = await db.refund.findUnique({ where: { id: refundId }, include: { payment: true } });
  if (!r) return { ok: false, error: "Refund not found." };
  if (!MANUAL_PROVIDERS.includes(r.payment.provider)) throw new RefundError("Online payments are refunded through the gateway.");
  const res = await db.refund.updateMany({ where: { id: r.id, status: "pending" }, data: { status: "processed", processedAt: new Date(), error: null } });
  if (res.count) {
    await logOrderEvent(db, r.payment.orderId, { actor: "admin", message: `Refund of ${formatINR(r.amount)} paid back by the shop: ${note}` });
    await issueCreditNotes(r.payment.orderId); // GST (D-082); never throws
  }
  return { ok: true };
}
