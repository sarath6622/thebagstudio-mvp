import "server-only";
import { db } from "./db";
import { gateway } from "./payments";

/**
 * The order's gateway order id, created on first use (D-053). Called when the payment page opens. Safe when
 * two page loads race: the guarded update keeps the first one, and the other gateway order is never used.
 * An id made by a different gateway (e.g. the test gateway, before switching to Razorpay) is replaced: a
 * payment against the old id is then refused by markOrderPaid, which is right, as that gateway is off.
 */
export async function ensureGatewayOrder(order: { id: string; number: string; total: number; gatewayOrderId: string | null }) {
  const current = order.gatewayOrderId;
  if (current && gateway.ownsOrderId(current)) return current;
  const { providerOrderId } = await gateway.createOrder({ orderId: order.id, number: order.number, amount: order.total });
  const res = await db.order.updateMany({ where: { id: order.id, gatewayOrderId: current }, data: { gatewayOrderId: providerOrderId } });
  if (res.count === 1) return providerOrderId;
  return (await db.order.findUniqueOrThrow({ where: { id: order.id }, select: { gatewayOrderId: true } })).gatewayOrderId!;
}
