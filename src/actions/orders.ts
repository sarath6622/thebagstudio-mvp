"use server";

import { randomUUID } from "crypto";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { Prisma } from "@prisma/client";
import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getCartLines } from "@/lib/cart";
import { shippingFor } from "@/lib/money";
import { gateway } from "@/lib/payments";
import { orderNumber } from "@/lib/utils";
import { logOrderEvent } from "@/lib/order-events";
import { UNPAID_STATUSES, canTransition, isPaidStatus, type OrderStatus } from "@/lib/order-state";
import { OrderTransitionError, transitionOrder } from "@/lib/order-transition";
import { OutOfStockError, holdStock, holdUntil, releaseStock } from "@/lib/stock";
import { expireStaleOrders } from "@/lib/order-expiry";
import { markOrderPaid } from "@/lib/mark-paid";
import { recordPaymentFailure } from "@/lib/payment-failure";
import { parseArgs, zId } from "@/lib/validate";
import { hitLimit, tryAgainIn } from "@/lib/limits";
import { log, requestIdFrom } from "@/lib/log";

const addressSchema = z.object({
  name: z.string().trim().min(2, "Enter the recipient's name").max(80, "Name is too long"),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit phone"),
  line1: z.string().trim().min(3, "Enter house / street").max(200, "Address line is too long"),
  line2: z.string().trim().max(200, "Address line is too long").optional(),
  city: z.string().trim().min(2, "Enter city").max(80, "City is too long"),
  state: z.string().trim().min(2, "Enter state").max(60, "State is too long"),
  pincode: z.string().trim().regex(/^\d{6}$/, "Enter a valid 6-digit PIN code"),
});

/** `checkoutKey`: a fresh key for the form to use next (sent when the old one can't be reused). */
export type CheckoutState = { error?: string; checkoutKey?: string };

/**
 * A "Place order" whose checkout key was already used (D-054): go to the order it created (payment if
 * unpaid, the order page if paid). If that order was cancelled or expired, hand the form a fresh key so the
 * next tap places a new order. Returns null if the key hasn't been used.
 */
async function resumeCheckout(key: string, userId: string): Promise<CheckoutState | null> {
  const existing = await db.order.findUnique({ where: { checkoutKey: key }, select: { id: true, userId: true, status: true } });
  if (!existing) return null;
  if (existing.userId !== userId) return { error: "This checkout page is out of date. Please try again.", checkoutKey: randomUUID() };
  if (UNPAID_STATUSES.includes(existing.status as OrderStatus)) redirect(`/pay/${existing.id}`);
  if (isPaidStatus(existing.status)) redirect(`/orders/${existing.id}`);
  return {
    error: "Your earlier order from this page was cancelled or not paid in time. Tap the button again to place a new order.",
    checkoutKey: randomUUID(),
  };
}

/** Unpaid orders (holding stock) one customer can have at a time. */
const MAX_UNPAID_HOLDS = 3;

export async function placeOrder(_: CheckoutState, form: FormData): Promise<CheckoutState> {
  const user = await requireUser("/checkout");
  const parsed = addressSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const a = parsed.data;

  // Same checkout page submitted again (double tap, retry, second tab): don't make a second order.
  // A page cached from before v0.7.7 has no key; it still works, just without this protection.
  const key = z.string().uuid().safeParse(form.get("checkoutKey"));
  const checkoutKey = key.success ? key.data : null;
  if (checkoutKey) {
    const resumed = await resumeCheckout(checkoutKey, user.id);
    if (resumed) return resumed;
  }

  // Put stock from expired holds back on sale before checking what's left (D-050).
  await expireStaleOrders();

  // Abuse limits (D-069): unpaid orders hold stock, so cap how many one account holds at once, and how often it orders.
  const holding = await db.order.count({ where: { userId: user.id, status: "PENDING_PAYMENT", stockReserved: true } });
  if (holding >= MAX_UNPAID_HOLDS) return { error: "You already have unpaid orders waiting. Pay for or cancel one of them in My orders first." };
  const limit = await hitLimit("order", user.id);
  if (!limit.ok) return { error: `That's a lot of orders in a short time. ${tryAgainIn(limit)}` };
  const lines = await getCartLines();
  if (!lines.length) return { error: "Your cart is empty." };
  const short = lines.find((l) => l.quantity > l.product.stock);
  if (short) return { error: `Only ${short.product.stock} left of “${short.product.name}”. Please update your cart.` };

  const subtotal = lines.reduce((s, l) => s + l.product.price * l.quantity, 0);
  const shipping = shippingFor(subtotal);

  // Remember address for next time (one saved address in MVP).
  const saved = await db.address.findFirst({ where: { userId: user.id } });
  const addrData = { name: a.name, phone: a.phone, line1: a.line1, line2: a.line2, city: a.city, state: a.state, pincode: a.pincode };
  if (saved) await db.address.update({ where: { id: saved.id }, data: addrData });
  else await db.address.create({ data: { userId: user.id, ...addrData } });
  if (!user.name) await db.user.update({ where: { id: user.id }, data: { name: a.name } });

  // Create the order and take its stock together: if anything sold out meanwhile, no order is created.
  let order;
  try {
    order = await db.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          number: orderNumber(),
          userId: user.id,
          checkoutKey,
          reservedUntil: holdUntil(),
          subtotal,
          shipping,
          total: subtotal + shipping,
          shipName: a.name,
          shipPhone: a.phone,
          shipLine1: a.line1,
          shipLine2: a.line2,
          shipCity: a.city,
          shipState: a.state,
          shipPincode: a.pincode,
          items: {
            create: lines.map((l) => ({
              productId: l.product.id,
              name: l.product.name,
              price: l.product.price,
              quantity: l.quantity,
              image: l.product.images[0]?.url,
              hsnCode: l.product.hsnCode, // tax snapshot for the invoice (D-082)
              gstRate: l.product.gstRate,
            })),
          },
        },
        include: { items: true },
      });
      await holdStock(tx, created.id, created.items);
      await logOrderEvent(tx, created.id, { actor: "customer", status: "PENDING_PAYMENT", message: "Order placed; items reserved" });
      return created;
    });
  } catch (e) {
    if (e instanceof OutOfStockError) return { error: e.message };
    // Two submits with the same key at the same moment: the database kept the first; follow it.
    if (checkoutKey && e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const resumed = await resumeCheckout(checkoutKey, user.id);
      if (resumed) return resumed;
    }
    throw e;
  }
  refresh(); // redraws this page (cart badge, login state); never revalidatePath("/", "layout") here (D-078)

  redirect(`/pay/${order.id}`);
}

// ── Payment (D-053) ──────────────────────────────────────────────────────────
// Success can only be confirmed with a gateway-signed return; the amount and status come from the gateway
// (`verifyReturn` → `fetchPayment`), never from the browser. Each action checks the order is the user's.

type PayResult = { ok: true } | { ok: false; error: string };

const returnSchema = z.object({
  providerOrderId: z.string().min(1).max(1000),
  providerPaymentId: z.string().min(1).max(1000),
  signature: z.string().min(1).max(200),
});

/** The checkout's success callback (test gateway now, Razorpay's handler in P1.2). */
export async function confirmOnlinePayment(orderId: string, payload: unknown): Promise<PayResult> {
  const user = await requireUser();
  parseArgs(zId, orderId, "order id");
  const order = await db.order.findFirst({ where: { id: orderId, userId: user.id }, select: { id: true } });
  if (!order) return { ok: false, error: "Order not found" };
  const parsed = returnSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Invalid payment response." };

  const verified = await gateway.verifyReturn(parsed.data);
  if (!verified.ok) {
    log.error("payments", "payment return verification failed", { orderId, reason: verified.reason, requestId: requestIdFrom(await headers()) });
    return { ok: false, error: "We couldn't verify this payment. If money left your account, contact us with your order number." };
  }
  const p = verified.payment;
  // TODO(P1.2): Razorpay can report "authorized" (not yet captured); capture it or wait for the webhook.
  if (p.status !== "captured") return { ok: false, error: "The payment hasn't completed yet." };
  const res = await markOrderPaid({
    orderId,
    amount: p.amount,
    source: "gateway",
    provider: gateway.name,
    providerOrderId: p.providerOrderId,
    reference: p.providerPaymentId,
    method: p.method,
  });
  return res.ok ? { ok: true } : { ok: false, error: res.message };
}

const failureSchema = z.object({ providerPaymentId: z.string().max(1000).optional() });

/**
 * The checkout's failure callback. Only ever moves an unpaid order to PAYMENT_FAILED, so a browser gains
 * nothing by calling it. The reason shown in the history comes from the gateway, not the browser.
 */
export async function reportPaymentFailure(orderId: string, input: unknown): Promise<PayResult> {
  const user = await requireUser();
  parseArgs(zId, orderId, "order id");
  const order = await db.order.findFirst({ where: { id: orderId, userId: user.id } });
  if (!order) return { ok: false, error: "Order not found" };
  const parsed = failureSchema.safeParse(input);
  const pid = parsed.success ? parsed.data.providerPaymentId : undefined;
  const { real } = await recordPaymentFailure(order, pid ? await gateway.fetchPayment(pid) : null);
  return { ok: false, error: real?.error ?? "Payment not completed." };
}

/** Cash on delivery: confirm the order now, collect on delivery. */
export async function confirmCod(orderId: string): Promise<PayResult> {
  const user = await requireUser();
  parseArgs(zId, orderId, "order id");
  const order = await db.order.findFirst({ where: { id: orderId, userId: user.id }, select: { id: true, total: true, status: true } });
  if (!order) return { ok: false, error: "Order not found" };
  if (!canTransition(order.status, "PAID", "system")) return { ok: true }; // already confirmed: the order page shows it
  const res = await markOrderPaid({ orderId, amount: order.total, source: "cod" });
  return res.ok ? { ok: true } : { ok: false, error: res.message };
}

export async function cancelOrder(orderId: string) {
  const user = await requireUser();
  parseArgs(zId, orderId, "order id");
  const order = await db.order.findFirst({ where: { id: orderId, userId: user.id }, include: { items: true } });
  if (!order || !canTransition(order.status, "CANCELLED", "customer")) return;
  try {
    await db.$transaction(async (tx) => {
      await transitionOrder(tx, { orderId, from: order.status, to: "CANCELLED", actor: "customer", message: "Cancelled by the customer" });
      await releaseStock(tx, orderId, order.items);
    });
  } catch (e) {
    // Paid in another tab a moment ago: don't cancel. The page reload shows the new status.
    if (!(e instanceof OrderTransitionError)) throw e;
  }
  refresh(); // redraws this page (cart badge, login state); never revalidatePath("/", "layout") here (D-078)
}

/** "Try again" on an expired order: take the stock again (if it's still there) and go back to payment. */
export async function retryOrder(orderId: string) {
  const user = await requireUser();
  parseArgs(zId, orderId, "order id");
  const order = await db.order.findFirst({ where: { id: orderId, userId: user.id }, include: { items: true } });
  if (!order) return;
  if (canTransition(order.status, "PENDING_PAYMENT", "customer")) {
    try {
      await db.$transaction(async (tx) => {
        await transitionOrder(tx, {
          orderId,
          from: order.status,
          to: "PENDING_PAYMENT",
          actor: "customer",
          data: { reservedUntil: holdUntil() },
          message: "Customer tried again; items reserved again",
        });
        await holdStock(tx, orderId, order.items);
      });
    } catch (e) {
      if (e instanceof OutOfStockError) redirect(`/orders/${orderId}?retry=soldout`);
      if (!(e instanceof OrderTransitionError)) throw e;
    }
    refresh(); // redraws this page (cart badge, login state); never revalidatePath("/", "layout") here (D-078)
  }
  redirect(`/pay/${orderId}`);
}
