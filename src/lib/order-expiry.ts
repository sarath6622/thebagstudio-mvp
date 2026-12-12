import "server-only";
import { after } from "next/server";
import { db } from "./db";
import { UNPAID_STATUSES } from "./order-state";
import { OrderTransitionError, transitionOrder } from "./order-transition";
import { ORDER_HOLD_MINUTES, releaseStock } from "./stock";
import { log } from "./log";

/**
 * Expire unpaid orders whose stock hold ran out, putting their stock back on sale (D-050).
 * Safe to run any number of times, from anywhere, concurrently: each order goes through the guarded
 * transition, so one that just got paid is skipped.
 */
export async function expireStaleOrders(limit = 50) {
  const due = await db.order.findMany({
    where: { status: { in: [...UNPAID_STATUSES] }, reservedUntil: { lt: new Date() } },
    select: { id: true, status: true, items: { select: { productId: true, name: true, quantity: true } } },
    orderBy: { reservedUntil: "asc" },
    take: limit,
  });
  let expired = 0;
  for (const o of due) {
    try {
      await db.$transaction(async (tx) => {
        await transitionOrder(tx, {
          orderId: o.id,
          from: o.status,
          to: "EXPIRED",
          actor: "system",
          message: `Not paid within ${ORDER_HOLD_MINUTES} minutes; items put back on sale`,
        });
        await releaseStock(tx, o.id, o.items);
      });
      expired++;
    } catch (e) {
      if (!(e instanceof OrderTransitionError)) throw e; // changed meanwhile (e.g. just paid): skip
    }
  }
  return { expired, more: due.length === limit };
}

let lastSweep = 0;

/**
 * Cheap "lazy cron": after the current response, expire stale orders, at most once a minute per
 * server instance. Called from the root layout so held stock comes back soon after its hold ends
 * even if the Vercel Cron job only runs daily (Hobby plan limit).
 */
export function sweepExpiredOrdersSoon() {
  const now = Date.now();
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  after(async () => {
    try {
      await expireStaleOrders();
    } catch (e) {
      log.error("order-expiry", "sweep failed", {}, e);
    }
  });
}
