import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { DummyGateway } from "@/lib/payments";
import { holdUntil } from "@/lib/stock";

/** Factories for integration tests. Only ever used against the throwaway test database. */

export const dummy = new DummyGateway();

/** Deletes every row of the store's data (children first). */
export async function resetDb() {
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename::text AS tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(", ");
  if (list) await db.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

const uid = () => randomUUID().slice(0, 8);

export async function makeProduct(opts: { stock?: number; price?: number; name?: string } = {}) {
  const category = await db.category.upsert({ where: { slug: "test" }, update: {}, create: { name: "Test", slug: "test" } });
  const id = uid();
  return db.product.create({
    data: {
      name: opts.name ?? `Bag ${id}`,
      slug: `bag-${id}`,
      description: "Test bag",
      categoryId: category.id,
      price: opts.price ?? 1500_00,
      mrp: opts.price ?? 1500_00,
      stock: opts.stock ?? 10,
      hsnCode: "4202", // GST details (D-082): without them an order can't be shipped
      gstRate: 18,
    },
  });
}

export async function makeUser(phone = `+9198${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`) {
  return db.user.create({ data: { phone, name: "Test Customer" } });
}

type Line = { product: { id: string; name: string; price: number }; quantity: number };

/**
 * An order as checkout leaves it: PENDING_PAYMENT, holding no stock yet unless `held` (then the stock is
 * actually taken), with a dummy-gateway order id so payments can be made against it.
 */
export async function makeOrder(opts: { lines: Line[]; userId?: string; held?: boolean; status?: string; reservedUntil?: Date | null }) {
  const userId = opts.userId ?? (await makeUser()).id;
  const subtotal = opts.lines.reduce((s, l) => s + l.product.price * l.quantity, 0);
  const order = await db.order.create({
    data: {
      number: `TBS-T${uid().toUpperCase()}`,
      userId,
      status: opts.status ?? "PENDING_PAYMENT",
      subtotal,
      shipping: 0,
      total: subtotal,
      reservedUntil: opts.reservedUntil === undefined ? holdUntil() : opts.reservedUntil,
      shipName: "Test Customer",
      shipPhone: "+919876543210",
      shipLine1: "1 Test Road",
      shipCity: "Kochi",
      shipState: "Kerala",
      shipPincode: "682001",
      items: { create: opts.lines.map((l) => ({ productId: l.product.id, name: l.product.name, price: l.product.price, quantity: l.quantity })) },
    },
    include: { items: true },
  });
  const { providerOrderId } = await dummy.createOrder({ orderId: order.id, amount: order.total });
  if (opts.held) {
    for (const l of opts.lines) await db.product.update({ where: { id: l.product.id }, data: { stock: { decrement: l.quantity } } });
  }
  return db.order.update({ where: { id: order.id }, data: { gatewayOrderId: providerOrderId, stockReserved: !!opts.held }, include: { items: true } });
}

/** A successful dummy-gateway payment against an order's gateway order, as the checkout would return it. */
export async function pay(order: { gatewayOrderId: string | null }) {
  const res = dummy.charge(order.gatewayOrderId!, "UPI", "success");
  if (!res.ok) throw new Error(res.error);
  return (await dummy.fetchPayment(res.payload.providerPaymentId))!;
}

/** markOrderPaid input for a gateway payment. */
export const gatewayPaid = (orderId: string, p: { providerPaymentId: string; providerOrderId: string; amount: number; method: string }, amount = p.amount) => ({
  orderId,
  amount,
  source: "gateway" as const,
  provider: "dummy",
  providerOrderId: p.providerOrderId,
  reference: p.providerPaymentId,
  method: p.method,
});

export const stockOf = async (productId: string) => (await db.product.findUniqueOrThrow({ where: { id: productId } })).stock;
