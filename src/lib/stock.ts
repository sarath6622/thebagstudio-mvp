import "server-only";
import type { Prisma } from "@prisma/client";

/**
 * Stock held by orders (D-050). An order takes stock when it's placed and gives it back when it's
 * cancelled or expires. `Order.stockReserved` records whether it currently holds stock, and both helpers
 * flip that flag with a guarded update first, so each order takes and returns stock at most once
 * no matter how many paths (customer, admin, payment, expiry job) touch it.
 *
 * Always call these inside the same `$transaction` as the status change.
 */

/** How long an unpaid order holds its stock. */
export const ORDER_HOLD_MINUTES = 15;
export const holdUntil = (from = Date.now()) => new Date(from + ORDER_HOLD_MINUTES * 60_000);

type Item = { productId: string; name: string; quantity: number };

/** Not enough stock to hold an order. `message` is safe to show. */
export class OutOfStockError extends Error {
  constructor(public itemName: string) {
    super(`Sorry, “${itemName}” just sold out. Please update your cart.`);
  }
}

/**
 * Take stock for an order that doesn't hold any yet. Returns false (and does nothing) if it already does.
 * Throws OutOfStockError if any item is short; the caller's transaction then rolls everything back.
 */
export async function holdStock(tx: Prisma.TransactionClient, orderId: string, items: Item[]) {
  const flip = await tx.order.updateMany({ where: { id: orderId, stockReserved: false }, data: { stockReserved: true } });
  if (flip.count === 0) return false;
  for (const i of items) {
    const res = await tx.product.updateMany({
      where: { id: i.productId, stock: { gte: i.quantity } },
      data: { stock: { decrement: i.quantity } },
    });
    if (res.count === 0) throw new OutOfStockError(i.name);
  }
  return true;
}

/** Give an order's stock back. Returns false (and does nothing) if it holds none. Clears the hold time. */
export async function releaseStock(tx: Prisma.TransactionClient, orderId: string, items: Item[]) {
  const flip = await tx.order.updateMany({
    where: { id: orderId, stockReserved: true },
    data: { stockReserved: false, reservedUntil: null },
  });
  if (flip.count === 0) return false;
  for (const i of items) {
    await tx.product.update({ where: { id: i.productId }, data: { stock: { increment: i.quantity } } });
  }
  return true;
}
