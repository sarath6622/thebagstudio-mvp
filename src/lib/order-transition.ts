import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";
import { logOrderEvent } from "./order-events";
import { canTransition, isPaidStatus, transitionError, type OrderActor, type OrderStatus } from "./order-state";

type Client = PrismaClient | Prisma.TransactionClient;

/** A refused status change. `message` is safe to show to the user. */
export class OrderTransitionError extends Error {}

/**
 * The only way to change `Order.status` (D-049).
 *
 * - Checks the move against the state machine for `actor`.
 * - Guarded write: updates only if the order is still in `from`. If someone else changed it
 *   in the meantime (double tap, webhook + return handler, two admins), this throws instead of
 *   overwriting. Call it inside the same `$transaction` as any stock change, so a lost race
 *   rolls the stock change back too.
 * - Appends an OrderEvent.
 */
export async function transitionOrder(
  client: Client,
  input: {
    orderId: string;
    from: string;
    to: OrderStatus;
    actor: OrderActor;
    message?: string;
    data?: Omit<Prisma.OrderUpdateManyMutationInput, "status">;
    /** Required to move an unpaid/expired order to PAID; only `markOrderPaid()` passes it (D-051). */
    payment?: { amount: number; reference: string | null };
  },
) {
  const { orderId, from, to, actor } = input;
  if (!canTransition(from, to, actor)) throw new OrderTransitionError(transitionError(from, to));
  if (to === "PAID" && !isPaidStatus(from) && !input.payment) {
    // Programming error, not a user-facing refusal: payment confirmations must go through markOrderPaid().
    throw new Error("Use markOrderPaid() to mark an unpaid order as paid.");
  }
  const res = await client.order.updateMany({
    where: { id: orderId, status: from },
    data: { ...input.data, status: to },
  });
  if (res.count !== 1) {
    throw new OrderTransitionError("This order was just updated by someone else. Refresh the page and try again.");
  }
  await logOrderEvent(client, orderId, { actor, status: to, message: input.message });
}
