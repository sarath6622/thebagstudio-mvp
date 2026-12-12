import "server-only";
import { revalidatePath } from "next/cache";
import { db } from "./db";
import { formatINR } from "./money";
import { logOrderEvent } from "./order-events";
import { canTransition, isPaidStatus, transitionError } from "./order-state";
import { OrderTransitionError, transitionOrder } from "./order-transition";
import { OutOfStockError, holdStock } from "./stock";
import { recordGatewayPayment, requestRefund } from "./ledger";
import { sendPendingRefunds } from "./refunds";
import { alert } from "./alerts";
import { log } from "./log";

/**
 * The ONLY way an unpaid (or expired) order becomes PAID (D-051). Used by the payment page today, and by
 * the Razorpay return handler and webhook later (plan P1.2/P1.3), COD confirmation, and the admin's
 * "Mark confirmed" (bank transfer etc.). `transitionOrder` refuses unpaid → PAID without the `payment`
 * this passes, so other code can't skip these checks.
 *
 * Money first (D-052): a gateway payment is written to the ledger (Payment row, idempotent by its id)
 * BEFORE we try to confirm the order. If the order then can't be confirmed (wrong amount, already paid by
 * another payment, cancelled, sold out), the payment gets a pending Refund and a "Refund …" history line.
 *
 * - Amount must equal the order total exactly (paise).
 * - Idempotent: the same payment arriving again (webhook retry, return handler + webhook, even at the same
 *   moment) is a no-op success.
 * - In one transaction: guarded status change, stock hold (no-op if already held), the COD / manual
 *   Payment row, and clearing those items from the buyer's cart (by the order's owner, so it works without
 *   a logged-in user, e.g. from a webhook).
 */
export type PaymentSource = "gateway" | "cod" | "admin";

export type MarkPaidInput = {
  orderId: string;
  /** Amount actually paid, in paise. For COD and admin confirmations, the order total. */
  amount: number;
  source: PaymentSource;
  /** Gateway name (`gateway.name`: dummy | razorpay). Required for source "gateway". */
  provider?: string;
  /** UPI | CARD | NETBANKING | COD. Admin confirmations keep the order's existing method if not given. */
  method?: string;
  /** Gateway payment id. Required for source "gateway"; recognises the same payment arriving twice. */
  reference?: string;
  /** Gateway order id the payment was made against. Required for source "gateway"; must be this order's. */
  providerOrderId?: string;
  /** Required for source "admin": how it was paid (shown in the order history and on the Payment row). */
  note?: string;
  /** Source "admin": the admin's user id, stored on the Payment row. */
  adminId?: string;
};

export type MarkPaidResult =
  | { ok: true; alreadyPaid: boolean }
  | {
      ok: false;
      reason:
        | "not_found"
        | "not_payable"
        | "amount_mismatch"
        | "duplicate_payment"
        | "out_of_stock"
        | "changed"
        | "note_required"
        | "bad_input";
      message: string;
    };

type Failure = Extract<MarkPaidResult, { ok: false }>;
const fail = (reason: Failure["reason"], message: string): Failure => ({ ok: false, reason, message });

export async function markOrderPaid(input: MarkPaidInput): Promise<MarkPaidResult> {
  const { orderId, amount, source } = input;
  const actor = source === "admin" ? "admin" : "system";
  const note = input.note?.trim().slice(0, 200);
  if (source === "admin" && !note) return fail("note_required", "Add a note saying how this order was paid.");
  if (source === "gateway" && (!input.reference || !input.provider || !input.providerOrderId)) return fail("bad_input", "Payment reference missing.");
  if (!Number.isInteger(amount) || amount <= 0) return fail("bad_input", "Invalid payment amount.");

  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) return fail("not_found", "Order not found.");

  // A payment made against another order's gateway order isn't this order's money (replayed or tampered).
  if (source === "gateway" && order.gatewayOrderId !== input.providerOrderId) {
    await alert("payment_mismatch", "A payment was made for a different order's checkout; it wasn't applied.", { orderNumber: order.number, paymentId: input.reference, gatewayOrderId: input.providerOrderId });
    return fail("bad_input", "This payment belongs to a different order.");
  }

  // 1. Money first: put the gateway payment on record whatever happens next.
  const payment =
    source === "gateway"
      ? await recordGatewayPayment({
          orderId,
          provider: input.provider!,
          providerOrderId: input.providerOrderId!,
          providerPaymentId: input.reference!,
          amount,
          method: input.method,
        })
      : null;
  if (payment && payment.orderId !== orderId) {
    await alert("payment_mismatch", "A payment already recorded for another order was offered to this one; it wasn't applied.", { orderNumber: order.number, paymentId: input.reference, recordedOrderId: payment.orderId });
    return fail("bad_input", "This payment belongs to a different order.");
  }

  /** The order can't take this gateway payment: refund it at once (once per payment, D-057) and report why. */
  const refundAndFail = async (reason: Failure["reason"], why: string, message: string) => {
    if (payment) {
      await alert(
        reason === "amount_mismatch" ? "payment_mismatch" : "auto_refund",
        `A payment on ${order.number} couldn't be applied (${why}); it is being refunded.`,
        { orderNumber: order.number, paymentId: input.reference, amount, orderTotal: order.total, reason },
      );
      await requestRefund(db, { paymentId: payment.id, orderId, reason: why, createdBy: "system", actor: "system" });
      const sent = await sendPendingRefunds(orderId);
      // Not sent: it stays on the admin dashboard's "Refunds to check" list (sendPendingRefunds alerts the owner).
      if (sent.errors.length) log.warn("payments", "automatic refund not sent", { orderNumber: order.number, errors: sent.errors });
    }
    return fail(reason, message);
  };

  // 2. Already paid: the same payment again is fine; a different one means the customer paid twice.
  if (isPaidStatus(order.status)) {
    if (input.reference && order.paymentRef === input.reference) return { ok: true, alreadyPaid: true };
    return refundAndFail("duplicate_payment", "the order was already paid", "This order is already paid.");
  }
  if (!canTransition(order.status, "PAID", actor)) {
    return refundAndFail("not_payable", `the order is ${order.status.toLowerCase().replace("_", " ")}`, transitionError(order.status, "PAID"));
  }
  if (amount !== order.total) {
    await logOrderEvent(db, orderId, {
      actor: "system",
      message: `Payment of ${formatINR(amount)} doesn't match the order total ${formatINR(order.total)}. Not marked as paid.`,
    });
    return refundAndFail("amount_mismatch", "wrong amount paid", "The amount paid doesn't match the order total. The shop has been notified.");
  }

  // 3. Confirm the order.
  const message =
    source === "cod" ? "Confirmed: cash on delivery" : source === "admin" ? `Marked as paid by the shop: ${note}` : `Payment received (${input.method ?? "online"})`;
  try {
    await db.$transaction(async (tx) => {
      await transitionOrder(tx, {
        orderId,
        from: order.status,
        to: "PAID",
        actor,
        payment: { amount, reference: input.reference ?? null },
        data: {
          paymentMethod: source === "cod" ? "COD" : (input.method ?? order.paymentMethod),
          paymentRef: input.reference ?? (source === "cod" ? "COD" : order.paymentRef),
          reservedUntil: null,
        },
        message,
      });
      // Placed orders already hold stock (D-050); this takes it only for expired or pre-v0.7.3 orders.
      await holdStock(tx, orderId, order.items);
      // COD: money is due on delivery (captured when the shop marks it Delivered). Manual: received.
      if (source === "cod") {
        await tx.payment.create({ data: { orderId, provider: "cod", amount, method: "COD", status: "pending" } });
      } else if (source === "admin") {
        await tx.payment.create({
          data: { orderId, provider: "manual", amount, method: order.paymentMethod, status: "captured", note, createdBy: input.adminId },
        });
      }
      await tx.cartItem.deleteMany({ where: { userId: order.userId, productId: { in: order.items.map((i) => i.productId) } } });
    });
  } catch (e) {
    if (e instanceof OutOfStockError) {
      if (source === "admin") return fail("out_of_stock", `Not enough stock of “${e.itemName}” to confirm this order.`);
      return refundAndFail("out_of_stock", `“${e.itemName}” sold out before the payment arrived`, e.message);
    }
    if (e instanceof OrderTransitionError) {
      // Changed meanwhile. If it was this same payment landing twice at once, that's success.
      const now = await db.order.findUnique({ where: { id: orderId }, select: { status: true, paymentRef: true } });
      if (now && isPaidStatus(now.status) && input.reference && now.paymentRef === input.reference) {
        return { ok: true, alreadyPaid: true };
      }
      // Paid by a different payment a moment ago: this one goes back.
      if (now && isPaidStatus(now.status)) return refundAndFail("duplicate_payment", "the order was already paid", "This order is already paid.");
      return fail("changed", e.message);
    }
    throw e;
  }
  log.info("payments", "order paid", { orderNumber: order.number, orderId, amount, source, paymentId: input.reference });
  revalidatePath(`/orders/${orderId}`); // only this order's pages: "/" would clear the store's data cache (D-078)
  revalidatePath("/orders");
  return { ok: true, alreadyPaid: false };
}
