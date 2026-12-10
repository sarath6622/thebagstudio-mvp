import "server-only";
import { Prisma, type PrismaClient } from "@prisma/client";
import { db } from "./db";
import { formatINR } from "./money";
import { logOrderEvent } from "./order-events";

/**
 * Money ledger (D-052): Payment rows for money in (or COD money due), Refund rows for money going back.
 * Every rupee that reaches us gets a Payment row before we try to confirm the order, so a payment for a
 * wrong amount, a cancelled order or sold-out stock is still on record, with a pending refund.
 * Rows are never deleted; statuses only move forward.
 */

type Client = PrismaClient | Prisma.TransactionClient;

const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/**
 * Record a gateway payment that has been captured. Idempotent by the gateway's payment id: if it's already
 * recorded, returns the existing row. Runs outside any order transaction on purpose, so the money stays on
 * record even if confirming the order then fails.
 */
export async function recordGatewayPayment(input: {
  orderId: string;
  provider: string;
  providerOrderId: string;
  providerPaymentId: string;
  amount: number;
  method?: string;
}) {
  try {
    return await db.payment.create({
      data: {
        orderId: input.orderId,
        provider: input.provider,
        providerOrderId: input.providerOrderId,
        providerPaymentId: input.providerPaymentId,
        amount: input.amount,
        method: input.method,
        status: "captured",
      },
    });
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    return db.payment.findUniqueOrThrow({ where: { providerPaymentId: input.providerPaymentId } });
  }
}

/** A refund the shop asked for can't be made (shown to the admin as is). */
export class RefundError extends Error {}

/** Paise of this payment not yet refunded or on its way back (failed refunds don't count). */
export const refundable = (p: { amount: number; refunds: { amount: number; status: string }[] }) =>
  p.amount - p.refunds.filter((r) => r.status !== "failed").reduce((s, r) => s + r.amount, 0);

/**
 * Record that (part of) a payment must go back to the customer (D-057). Creates a pending Refund row and a
 * "Refund …" history line; sending it to the gateway is `sendRefund` (src/lib/refunds.ts), after the
 * transaction. The payment row is locked meanwhile, so two refunds at once can't exceed what was paid.
 * - No `amount` (automatic refunds: cancelled, wrong amount, paid twice, sold out): everything still
 *   refundable, and at most once per payment (returns null if a refund already exists).
 * - With `amount` (the shop's Refund button): any part of what's left; throws RefundError if it's too much.
 */
export async function requestRefund(
  client: Client,
  input: { paymentId: string; orderId: string; reason: string; createdBy: string; actor: "admin" | "system"; amount?: number },
) {
  const run = async (tx: Prisma.TransactionClient) => {
    await tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${input.paymentId} FOR UPDATE`;
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: input.paymentId }, include: { refunds: true } });
    if (payment.status !== "captured") throw new RefundError("Only money that was received can be refunded.");
    const left = refundable(payment);
    let amount = input.amount;
    if (amount === undefined) {
      if (payment.refunds.some((r) => r.status !== "failed")) return null;
      amount = left;
    } else if (!Number.isInteger(amount) || amount <= 0 || amount > left) {
      throw new RefundError(left > 0 ? `You can refund up to ${formatINR(left)} of this payment.` : "This payment has been fully refunded.");
    }
    if (amount <= 0) return null;
    const refund = await tx.refund.create({
      data: { paymentId: payment.id, amount, reason: input.reason, status: "pending", createdBy: input.createdBy },
    });
    await logOrderEvent(tx, input.orderId, {
      actor: input.actor,
      message: `Refund ${formatINR(amount)} to the customer: ${input.reason}${payment.providerPaymentId ? ` (${payment.providerPaymentId})` : ""}.`,
    });
    return refund;
  };
  return "$transaction" in client ? client.$transaction(run) : run(client);
}

/**
 * Keep the ledger in step with an admin status change (called inside its transaction):
 * - DELIVERED: COD money still to collect is now collected.
 * - CANCELLED: COD money not yet collected is voided; captured payments get a pending refund.
 */
export async function syncLedgerForStatus(tx: Prisma.TransactionClient, orderId: string, status: string, adminId: string) {
  if (status === "DELIVERED") {
    await tx.payment.updateMany({ where: { orderId, provider: "cod", status: "pending" }, data: { status: "captured" } });
  }
  if (status === "CANCELLED") {
    await tx.payment.updateMany({ where: { orderId, provider: "cod", status: "pending" }, data: { status: "voided" } });
    const captured = await tx.payment.findMany({ where: { orderId, status: "captured" } });
    for (const p of captured) {
      await requestRefund(tx, { paymentId: p.id, orderId, reason: "order cancelled by the shop", createdBy: adminId, actor: "admin" });
    }
  }
}

/** Money summary for one order, in paise, derived only from ledger rows. */
export async function orderLedger(orderId: string) {
  const payments = await db.payment.findMany({ where: { orderId }, include: { refunds: true }, orderBy: { createdAt: "asc" } });
  const received = payments.filter((p) => p.status === "captured").reduce((s, p) => s + p.amount, 0);
  const toCollect = payments.filter((p) => p.status === "pending").reduce((s, p) => s + p.amount, 0);
  const refunds = payments.flatMap((p) => p.refunds);
  const refunded = refunds.filter((r) => r.status === "processed").reduce((s, r) => s + r.amount, 0);
  const refundPending = refunds.filter((r) => r.status === "pending").reduce((s, r) => s + r.amount, 0);
  const refundFailed = refunds.filter((r) => r.status === "failed").reduce((s, r) => s + r.amount, 0);
  return { payments, received, toCollect, refunded, refundPending, refundFailed, net: received - refunded };
}

/**
 * Store a provider event before processing it (webhooks, D-056). Returns null if this event was already
 * received AND processed (the provider re-delivered it), so the caller can answer 200 and stop. An event
 * whose earlier processing failed is returned again, so a redelivery retries it (processing is idempotent).
 */
export async function recordPaymentEvent(input: { provider: string; eventId: string; type: string; payload: Prisma.InputJsonValue }) {
  try {
    return await db.paymentEvent.create({ data: input });
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    const existing = await db.paymentEvent.findUnique({ where: { provider_eventId: { provider: input.provider, eventId: input.eventId } } });
    return existing && !existing.processedAt ? existing : null;
  }
}

/** Mark a stored event processed, or record why processing failed (it stays unprocessed, so a redelivery retries). */
export async function finishPaymentEvent(id: string, outcome: { ok: true } | { ok: false; error: string }) {
  await db.paymentEvent.update({
    where: { id },
    data: outcome.ok ? { processedAt: new Date(), error: null } : { error: outcome.error.slice(0, 1000) },
  });
}
