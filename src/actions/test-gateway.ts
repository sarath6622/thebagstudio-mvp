"use server";

import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { dummyGateway, type OnlineMethod } from "@/lib/payments";
import { parseArgs, zId } from "@/lib/validate";

/**
 * The test gateway's "payment server" (D-053): stands in for Razorpay taking the customer's money.
 * Returns what a real checkout returns (signed payment) or a failed payment id. Refused unless the test
 * gateway is the active one (PAYMENT_PROVIDER=dummy). P5.5 makes production refuse to start with it.
 */
export async function testGatewayCharge(orderId: string, method: OnlineMethod, outcome: "success" | "failure") {
  const user = await requireUser();
  parseArgs(zId, orderId, "order id");
  const dummy = dummyGateway();
  if (!dummy) return { ok: false as const, error: "The test gateway is switched off." };
  if (!["UPI", "CARD", "NETBANKING"].includes(method) || !["success", "failure"].includes(outcome)) return { ok: false as const, error: "Invalid request." };
  const order = await db.order.findFirst({ where: { id: orderId, userId: user.id }, select: { gatewayOrderId: true } });
  if (!order?.gatewayOrderId) return { ok: false as const, error: "Order not found" };
  return dummy.charge(order.gatewayOrderId, method, outcome);
}
