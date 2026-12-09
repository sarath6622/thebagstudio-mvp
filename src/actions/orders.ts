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

  const order = await db.order.create({
    data: {
      number: orderNumber(),
      userId: user.id,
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
  });

  await logOrderEvent(db, order.id, { actor: "customer", status: "PENDING_PAYMENT", message: "Order placed" });

  const session = await gateway.createSession(order);
  redirect(session.redirectUrl);
}

export async function completePayment(orderId: string, method: PaymentMethod, outcome: "success" | "failure") {
  const user = await requireUser();
  const order = await db.order.findFirst({ where: { id: orderId, userId: user.id }, include: { items: true } });
  if (!order) return { ok: false, error: "Order not found" };
  if (!["PENDING_PAYMENT", "PAYMENT_FAILED"].includes(order.status)) return { ok: true };

  const result =
    method === "COD"
      ? ({ ok: true, reference: "COD" } as const)
      : await gateway.verify({ orderId, outcome, method });

  if (!result.ok) {
    await db.order.update({ where: { id: orderId }, data: { status: "PAYMENT_FAILED", paymentMethod: method } });
    await logOrderEvent(db, orderId, { actor: "system", status: "PAYMENT_FAILED", message: `Payment failed (${method})${result.reason ? `: ${result.reason}` : ""}` });
    revalidatePath(`/orders/${orderId}`);
    return { ok: false, error: result.reason };
  }

  try {
    await db.$transaction(async (tx) => {
      for (const item of order.items) {
        const updated = await tx.product.updateMany({
          where: { id: item.productId, stock: { gte: item.quantity } },
          data: { stock: { decrement: item.quantity } },
        });
        if (updated.count === 0) throw new Error(`“${item.name}” just went out of stock.`);
      }
      await tx.order.update({
        where: { id: orderId },
        data: { status: "PAID", paymentMethod: method, paymentRef: result.reference },
      });
      await logOrderEvent(tx, orderId, {
        actor: "system",
        status: "PAID",
        message: method === "COD" ? "Confirmed: cash on delivery" : `Payment received (${method})`,
      });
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
  const order = await db.order.findFirst({ where: { id: orderId, userId: user.id } });
  if (!order || !["PENDING_PAYMENT", "PAYMENT_FAILED"].includes(order.status)) return;
  await db.order.update({ where: { id: orderId }, data: { status: "CANCELLED" } });
  await logOrderEvent(db, orderId, { actor: "customer", status: "CANCELLED", message: "Cancelled by the customer" });
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/orders");
}
