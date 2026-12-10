import "server-only";
import { revalidatePath } from "next/cache";
import { db } from "./db";
import { formatINR } from "./money";
import { logOrderEvent } from "./order-events";
import { markOrderPaid } from "./mark-paid";
import { recordPaymentFailure } from "./payment-failure";
import type { NormalizedEvent } from "./payments";

/**
 * Act on a verified gateway webhook (D-056). Safe to run more than once for the same event: every step is
 * idempotent (markOrderPaid recognises the same payment; failures only move unpaid orders; refund updates
 * are guarded). Returns a short note of what happened (logged, and in the response for debugging).
 * Throws only on unexpected errors, so the route answers 500 and the gateway retries.
 */
export async function handlePaymentEvent(provider: string, event: NormalizedEvent): Promise<string> {
  switch (event.type) {
    // Both arrive for one successful payment (order.paid also when the order is fully paid); whichever lands first confirms it.
    case "payment.captured":
    case "order.paid": {
      const p = event.payment;
      if (!p) return "no payment in event";
      if (p.status !== "captured") return `payment is ${p.status}, not captured`;
      const order = await db.order.findUnique({ where: { gatewayOrderId: p.providerOrderId }, select: { id: true } });
      if (!order) {
        // Money arrived for a gateway order we don't know. Reconciliation (P1.5) lists these.
        console.error(`[payments] ${provider} payment ${p.providerPaymentId} captured for unknown gateway order ${p.providerOrderId}`);
        return "no order for this payment";
      }
      const res = await markOrderPaid({
        orderId: order.id,
        amount: p.amount,
        source: "gateway",
        provider,
        providerOrderId: p.providerOrderId,
        reference: p.providerPaymentId,
        method: p.method,
      });
      return res.ok ? (res.alreadyPaid ? "already paid" : "order paid") : `not paid: ${res.reason}`;
    }

    case "payment.failed": {
      const p = event.payment;
      if (!p) return "no payment in event";
      const order = await db.order.findUnique({ where: { gatewayOrderId: p.providerOrderId }, select: { id: true, status: true, gatewayOrderId: true } });
      if (!order) return "no order for this payment";
      const { recorded } = await recordPaymentFailure(order, p);
      return recorded ? "failure recorded" : "order not awaiting payment";
    }

    // Settles a refund the store sent (D-057). Found by the gateway's refund id, or by our row id in its notes
    // (when the answer to sending it was lost). A refund made in the Razorpay dashboard has no row: logged.
    case "refund.processed":
    case "refund.failed": {
      const r = event.refund;
      if (!r) return "no refund in event";
      const row =
        (await db.refund.findUnique({ where: { providerRefundId: r.providerRefundId }, include: { payment: { select: { orderId: true } } } })) ??
        (r.ref ? await db.refund.findUnique({ where: { id: r.ref }, include: { payment: { select: { orderId: true } } } }) : null);
      if (!row) {
        console.warn(`[payments] ${provider} refund ${r.providerRefundId} (payment ${r.providerPaymentId}) wasn't made from the store`);
        return "refund not made from the store";
      }
      // An earlier attempt of a refund that was retried as a new gateway refund: not this row's money.
      if (row.providerRefundId && row.providerRefundId !== r.providerRefundId) return "earlier attempt of a retried refund";
      const status = event.type === "refund.processed" ? "processed" : "failed";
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

    default:
      return "ignored";
  }
}
