import { beforeEach, describe, expect, it } from "vitest";
import { db } from "./db";
import { markOrderPaid } from "./mark-paid";
import { gatewayPaid, makeOrder, makeProduct, pay, resetDb, stockOf } from "@/test/fixtures";

beforeEach(resetDb);

async function placed(stock = 5, quantity = 1) {
  const p = await makeProduct({ stock, price: 1250_00 });
  const order = await makeOrder({ lines: [{ product: p, quantity }], held: true });
  return { p, order };
}

const paymentsOf = (orderId: string) => db.payment.findMany({ where: { orderId }, include: { refunds: true } });

describe("markOrderPaid (real Postgres)", () => {
  it("confirms a held order: PAID, payment on record, stock not taken twice, cart cleared", async () => {
    const { p, order } = await placed(5, 2);
    await db.cartItem.create({ data: { userId: order.userId, productId: p.id, quantity: 2 } });
    const payment = await pay(order);

    const res = await markOrderPaid(gatewayPaid(order.id, payment));

    expect(res).toEqual({ ok: true, alreadyPaid: false });
    const after = await db.order.findUniqueOrThrow({ where: { id: order.id }, include: { events: true } });
    expect(after).toMatchObject({ status: "PAID", paymentRef: payment.providerPaymentId, paymentMethod: "UPI", reservedUntil: null });
    expect(after.events.some((e) => /Payment received/.test(e.message))).toBe(true);
    expect(await paymentsOf(order.id)).toMatchObject([{ amount: order.total, status: "captured", providerPaymentId: payment.providerPaymentId }]);
    expect(await stockOf(p.id)).toBe(3);
    expect(await db.cartItem.count({ where: { userId: order.userId } })).toBe(0);
  });

  it("is idempotent: the same payment again (webhook after the return) changes nothing", async () => {
    const { p, order } = await placed();
    const payment = await pay(order);

    await markOrderPaid(gatewayPaid(order.id, payment));
    const again = await markOrderPaid(gatewayPaid(order.id, payment));

    expect(again).toEqual({ ok: true, alreadyPaid: true });
    expect(await paymentsOf(order.id)).toHaveLength(1);
    expect(await db.refund.count()).toBe(0);
    expect(await stockOf(p.id)).toBe(4);
  });

  it("the same payment arriving twice at the same moment is recorded once and confirms once", async () => {
    const { p, order } = await placed();
    const payment = await pay(order);

    const results = await Promise.all([markOrderPaid(gatewayPaid(order.id, payment)), markOrderPaid(gatewayPaid(order.id, payment))]);

    expect(results.every((r) => r.ok)).toBe(true);
    expect(results.filter((r) => r.ok && !r.alreadyPaid)).toHaveLength(1);
    expect(await paymentsOf(order.id)).toHaveLength(1);
    expect(await db.refund.count()).toBe(0);
    expect(await stockOf(p.id)).toBe(4);
  });

  it("refuses a wrong amount: not paid, money kept on record and refunded in full", async () => {
    const { order } = await placed();
    const payment = await pay(order);

    const res = await markOrderPaid(gatewayPaid(order.id, payment, order.total - 100_00));

    expect(res).toMatchObject({ ok: false, reason: "amount_mismatch" });
    const after = await db.order.findUniqueOrThrow({ where: { id: order.id }, include: { events: true } });
    expect(after.status).toBe("PENDING_PAYMENT");
    expect(after.events.some((e) => /doesn't match the order total/.test(e.message))).toBe(true);
    const [p] = await paymentsOf(order.id);
    expect(p.amount).toBe(order.total - 100_00);
    expect(p.refunds).toMatchObject([{ amount: order.total - 100_00, status: "processed", createdBy: "system" }]);
  });

  it("a second, different payment for a paid order (customer paid twice) is refunded", async () => {
    const { order } = await placed();
    const first = await pay(order);
    const second = await pay(order);

    await markOrderPaid(gatewayPaid(order.id, first));
    const res = await markOrderPaid(gatewayPaid(order.id, second));

    expect(res).toMatchObject({ ok: false, reason: "duplicate_payment" });
    const payments = await paymentsOf(order.id);
    expect(payments).toHaveLength(2);
    expect(payments.find((x) => x.providerPaymentId === first.providerPaymentId)!.refunds).toHaveLength(0);
    expect(payments.find((x) => x.providerPaymentId === second.providerPaymentId)!.refunds).toMatchObject([{ amount: order.total, status: "processed" }]);
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).paymentRef).toBe(first.providerPaymentId);
  });

  it("refuses a payment made against another order's checkout, without recording it here", async () => {
    const a = await placed();
    const b = await placed();
    const paymentForB = await pay(b.order);

    const res = await markOrderPaid(gatewayPaid(a.order.id, paymentForB));

    expect(res).toMatchObject({ ok: false, reason: "bad_input" });
    expect((await db.order.findUniqueOrThrow({ where: { id: a.order.id } })).status).toBe("PENDING_PAYMENT");
    expect(await db.payment.count()).toBe(0);
  });

  it("a payment for a cancelled order is refunded, and the order stays cancelled", async () => {
    const { order } = await placed();
    await db.order.update({ where: { id: order.id }, data: { status: "CANCELLED", stockReserved: false } });

    const res = await markOrderPaid(gatewayPaid(order.id, await pay(order)));

    expect(res).toMatchObject({ ok: false, reason: "not_payable" });
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("CANCELLED");
    expect((await paymentsOf(order.id))[0].refunds).toHaveLength(1);
  });
});
