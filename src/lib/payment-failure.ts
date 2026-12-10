import "server-only";
import { revalidatePath } from "next/cache";
import { db } from "./db";
import { canTransition } from "./order-state";
import { OrderTransitionError, transitionOrder } from "./order-transition";
import type { NormalizedPayment } from "./payments";

/**
 * A payment attempt failed (checkout callback or webhook). Only ever moves an unpaid order to PAYMENT_FAILED,
 * keeping its stock hold; a paid, cancelled or expired order is left alone, so a late or replayed failure
 * can't undo a success. `payment` must come from the gateway (fetched or a signed webhook), never the browser;
 * it is only used if it belongs to this order's gateway order.
 */
export async function recordPaymentFailure(order: { id: string; status: string; gatewayOrderId: string | null }, payment: NormalizedPayment | null) {
  const real = payment && payment.status === "failed" && payment.providerOrderId === order.gatewayOrderId ? payment : null;
  if (!canTransition(order.status, "PAYMENT_FAILED", "system")) return { recorded: false, real };
  try {
    await transitionOrder(db, {
      orderId: order.id,
      from: order.status,
      to: "PAYMENT_FAILED",
      actor: "system",
      data: real ? { paymentMethod: real.method } : undefined,
      message: real ? `Payment failed (${real.method})${real.error ? `: ${real.error}` : ""}` : "Payment not completed",
    });
  } catch (e) {
    // Lost a race (e.g. a payment just succeeded in another tab): leave the order as it is now.
    if (!(e instanceof OrderTransitionError)) throw e;
    return { recorded: false, real };
  }
  revalidatePath(`/orders/${order.id}`);
  return { recorded: true, real };
}
