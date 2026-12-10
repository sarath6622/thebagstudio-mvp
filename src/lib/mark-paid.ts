import "server-only";
import { revalidatePath } from "next/cache";
import { db } from "./db";
import { formatINR } from "./money";
import { logOrderEvent } from "./order-events";
import { canTransition, isPaidStatus, transitionError } from "./order-state";
import { OrderTransitionError, transitionOrder } from "./order-transition";
import { OutOfStockError, holdStock } from "./stock";

/**
 * The ONLY way an unpaid (or expired) order becomes PAID (D-051). Used by the payment page today, and by
 * the Razorpay return handler and webhook later (plan P1.2/P1.3), COD confirmation, and the admin's
 * "Mark confirmed" (bank transfer etc.). `transitionOrder` refuses unpaid → PAID without the `payment`
 * this passes, so other code can't skip these checks.
 *
 * - Amount must equal the order total exactly (paise). A mismatch is logged on the order and NOT marked paid.
 * - Idempotent: the same payment reference arriving again (webhook retry, return handler + webhook) is a
 *   no-op success. A *different* payment for an already-paid order is flagged on the order for a refund.
 * - In one transaction: guarded status change, stock hold (no-op if already held), and clearing those items
 *   from the buyer's cart (by the order's owner, so it works without a logged-in user, e.g. from a webhook).
 *
 * Runs its own transaction. Plan P0.4 adds the Payment ledger row inside it.
 */
export type PaymentSource = "gateway" | "cod" | "admin";

export type MarkPaidInput = {
  orderId: string;
  /** Amount actually paid, in paise. For COD and admin confirmations, the order total. */
  amount: number;
  source: PaymentSource;
  /** UPI | CARD | NETBANKING | COD. Admin confirmations keep the order's existing method if not given. */
  method?: string;
  /** Gateway payment id ("COD" for cash on delivery). Used to recognise the same payment arriving twice. */
  reference?: string;
  /** Required for source "admin": how it was paid (shown in the order history). */
  note?: string;
};

export type MarkPaidResult =
  | { ok: true; alreadyPaid: boolean }
  | {
      ok: false;
      reason: "not_found" | "not_payable" | "amount_mismatch" | "duplicate_payment" | "out_of_stock" | "changed" | "note_required";
      message: string;
    };

const fail = (reason: Extract<MarkPaidResult, { ok: false }>["reason"], message: string): MarkPaidResult => ({ ok: false, reason, message });

export async function markOrderPaid(input: MarkPaidInput): Promise<MarkPaidResult> {
  const { orderId, amount, source } = input;
  const actor = source === "admin" ? "admin" : "system";
  const note = input.note?.trim().slice(0, 200);
  if (source === "admin" && !note) return fail("note_required", "Add a note saying how this order was paid.");

  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) return fail("not_found", "Order not found.");

  // Already paid: the same payment again is fine; a different one means the customer paid twice.
  if (isPaidStatus(order.status)) {
    if (input.reference && order.paymentRef === input.reference) return { ok: true, alreadyPaid: true };
    if (source === "gateway") {
      console.error(`[payments] second payment ${input.reference} for already-paid order ${order.number}`);
      await logOrderEvent(db, orderId, {
        actor: "system",
        message: `Another payment of ${formatINR(amount)} arrived (${input.reference ?? "no reference"}) for this already-paid order. Refund it.`,
      });
    }
    return fail("duplicate_payment", "This order is already paid.");
  }

  if (!canTransition(order.status, "PAID", actor)) return fail("not_payable", transitionError(order.status, "PAID"));

  if (amount !== order.total) {
    console.error(`[payments] amount mismatch on ${order.number}: paid ${amount}, total ${order.total}`);
    await logOrderEvent(db, orderId, {
      actor: "system",
      message: `Payment of ${formatINR(amount)} doesn't match the order total ${formatINR(order.total)} (${input.reference ?? "no reference"}). Not marked as paid.`,
    });
    return fail("amount_mismatch", "The amount paid doesn't match the order total. The shop has been notified.");
  }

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
          paymentMethod: input.method ?? order.paymentMethod,
          paymentRef: input.reference ?? order.paymentRef,
          reservedUntil: null,
        },
        message,
      });
      // Placed orders already hold stock (D-050); this takes it only for expired or pre-v0.7.3 orders.
      await holdStock(tx, orderId, order.items);
      await tx.cartItem.deleteMany({ where: { userId: order.userId, productId: { in: order.items.map((i) => i.productId) } } });
    });
  } catch (e) {
    if (e instanceof OutOfStockError) {
      if (source === "gateway") {
        // TODO(P1.4): refund automatically. Until then the shop sees this on the order.
        console.error(`[payments] paid order ${order.number} can't be fulfilled: ${e.itemName} sold out`);
        await logOrderEvent(db, orderId, {
          actor: "system",
          message: `Payment of ${formatINR(amount)} received (${input.reference ?? "no reference"}), but “${e.itemName}” sold out. Refund it.`,
        });
      }
      return fail("out_of_stock", source === "admin" ? `Not enough stock of “${e.itemName}” to confirm this order.` : e.message);
    }
    if (e instanceof OrderTransitionError) {
      // Changed meanwhile. If it was this same payment landing twice at once, that's success.
      const now = await db.order.findUnique({ where: { id: orderId }, select: { status: true, paymentRef: true } });
      if (now && isPaidStatus(now.status) && input.reference && now.paymentRef === input.reference) {
        return { ok: true, alreadyPaid: true };
      }
      return fail("changed", e.message);
    }
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: true, alreadyPaid: false };
}
