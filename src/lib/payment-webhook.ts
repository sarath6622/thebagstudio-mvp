import "server-only";
import { db } from "./db";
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

    // Refunds are sent from the admin with P1.4; these move our Refund row on. A refund made directly in the
    // Razorpay dashboard has no row here: logged for the shop to look at.
    case "refund.processed":
    case "refund.failed": {
      const r = event.refund;
      if (!r) return "no refund in event";
      const status = event.type === "refund.processed" ? "processed" : "failed";
      const res = await db.refund.updateMany({ where: { providerRefundId: r.providerRefundId, status: "pending" }, data: { status } });
      if (res.count) return `refund ${status}`;
      const known = await db.refund.count({ where: { providerRefundId: r.providerRefundId } });
      if (!known) console.warn(`[payments] ${provider} refund ${r.providerRefundId} (payment ${r.providerPaymentId}) wasn't made from the store`);
      return known ? "refund already updated" : "refund not made from the store";
    }

    default:
      return "ignored";
  }
}
