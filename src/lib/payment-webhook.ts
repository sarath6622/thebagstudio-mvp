import "server-only";
import { db } from "./db";
import { markOrderPaid } from "./mark-paid";
import { recordPaymentFailure } from "./payment-failure";
import { settleRefund } from "./refunds";
import { SITE_ID, type NormalizedEvent } from "./payments";
import { alert } from "./alerts";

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
        // Another site on the same Razorpay account (QA / local share test keys): not ours, not a problem.
        if (p.site && p.site !== SITE_ID) return "payment for another site";
        // Money arrived for a gateway order we don't know. Reconciliation (P1.5) lists these too.
        await alert("payment_mismatch", "Money was paid for a Razorpay order that isn't one of this store's orders.", { provider, paymentId: p.providerPaymentId, gatewayOrderId: p.providerOrderId, amount: p.amount });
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
      if (!event.refund) return "no refund in event";
      return settleRefund(provider, { ...event.refund, status: event.type === "refund.processed" ? "processed" : "failed" });
    }

    default:
      return "ignored";
  }
}
