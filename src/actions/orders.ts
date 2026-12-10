"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getCartLines } from "@/lib/cart";
import { shippingFor } from "@/lib/money";
import { gateway, type PaymentMethod } from "@/lib/payments";
import { orderNumber } from "@/lib/utils";
import { logOrderEvent } from "@/lib/order-events";
import { canTransition } from "@/lib/order-state";
import { OrderTransitionError, transitionOrder } from "@/lib/order-transition";
import { OutOfStockError, holdStock, holdUntil, releaseStock } from "@/lib/stock";
import { expireStaleOrders } from "@/lib/order-expiry";

const addressSchema = z.object({
  name: z.string().trim().min(2, "Enter the recipient's name"),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit phone"),
  line1: z.string().trim().min(3, "Enter house / street"),
  line2: z.string().trim().optional(),
  city: z.string().trim().min(2, "Enter city"),
  state: z.string().trim().min(2, "Enter state"),
  pincode: z.string().trim().regex(/^\d{6}$/, "Enter a valid 6-digit PIN code"),
});

export type CheckoutState = { error?: string };

export async function placeOrder(_: CheckoutState, form: FormData): Promise<CheckoutState> {
  const user = await requireUser("/checkout");
  const parsed = addressSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const a = parsed.data;

  // Put stock from expired holds back on sale before checking what's left (D-050).
  await expireStaleOrders();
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
    throw e;
  }
  revalidatePath("/", "layout");

  const session = await gateway.createSession(order);
  redirect(session.redirectUrl);
}

export async function completePayment(orderId: string, method: PaymentMethod, outcome: "success" | "failure") {
  const user = await requireUser();
  const order = await db.order.findFirst({ where: { id: orderId, userId: user.id }, include: { items: true } });
  if (!order) return { ok: false, error: "Order not found" };
  // Already paid/shipped/cancelled: nothing to do (the order page shows where it stands).
  if (!canTransition(order.status, "PAID", "system")) return { ok: true };

  const result =
    method === "COD"
      ? ({ ok: true, reference: "COD" } as const)
      : await gateway.verify({ orderId, outcome, method });

  if (!result.ok) {
    try {
      await transitionOrder(db, {
        orderId,
        from: order.status,
        to: "PAYMENT_FAILED",
        actor: "system",
        data: { paymentMethod: method },
        message: `Payment failed (${method})${result.reason ? `: ${result.reason}` : ""}`,
      });
    } catch {
      // Lost a race (e.g. a payment just succeeded in another tab): leave the order as it is now.
    }
    revalidatePath(`/orders/${orderId}`);
    return { ok: false, error: result.reason };
  }

  try {
    await db.$transaction(async (tx) => {
      // Guarded: a second concurrent confirmation fails here and nothing below runs.
      await transitionOrder(tx, {
        orderId,
        from: order.status,
        to: "PAID",
        actor: "system",
        data: { paymentMethod: method, paymentRef: result.reference, reservedUntil: null },
        message: method === "COD" ? "Confirmed: cash on delivery" : `Payment received (${method})`,
      });
      // Stock was taken when the order was placed (D-050). This only takes it for orders that don't hold
      // any: placed before v0.7.3, or paid after their hold expired. If that's short, everything rolls back.
      // TODO(P1.4): with a real gateway the money is already taken here, so refund instead of failing.
      await holdStock(tx, orderId, order.items);
      await tx.cartItem.deleteMany({
        where: { userId: user.id, productId: { in: order.items.map((i) => i.productId) } },
      });
    });
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function cancelOrder(orderId: string) {
  const user = await requireUser();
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
  revalidatePath("/", "layout");
}

/** "Try again" on an expired order: take the stock again (if it's still there) and go back to payment. */
export async function retryOrder(orderId: string) {
  const user = await requireUser();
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
    revalidatePath("/", "layout");
  }
  redirect(`/pay/${orderId}`);
}
