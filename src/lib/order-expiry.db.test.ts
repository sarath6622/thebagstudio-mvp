import { beforeEach, describe, expect, it } from "vitest";
import { db } from "./db";
import { expireStaleOrders } from "./order-expiry";
import { markOrderPaid } from "./mark-paid";
import { gatewayPaid, makeOrder, makeProduct, pay, resetDb, stockOf } from "@/test/fixtures";

beforeEach(resetDb);

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);

describe("unpaid order expiry (real Postgres)", () => {
  it("an order whose hold ran out expires and its stock goes back on sale", async () => {
    const p = await makeProduct({ stock: 5 });
    const order = await makeOrder({ lines: [{ product: p, quantity: 2 }], held: true, reservedUntil: minutesAgo(1) });
    expect(await stockOf(p.id)).toBe(3);

    expect(await expireStaleOrders()).toEqual({ expired: 1, more: false });

    const after = await db.order.findUniqueOrThrow({ where: { id: order.id }, include: { events: true } });
    expect(after.status).toBe("EXPIRED");
    expect(after.stockReserved).toBe(false);
    expect(after.events.map((e) => e.message).join()).toMatch(/put back on sale/);
    expect(await stockOf(p.id)).toBe(5);

    expect(await expireStaleOrders()).toEqual({ expired: 0, more: false }); // runs again harmlessly
    expect(await stockOf(p.id)).toBe(5);
  });

  it("leaves orders still within their hold, and paid orders, alone", async () => {
    const p = await makeProduct({ stock: 10 });
    const fresh = await makeOrder({ lines: [{ product: p, quantity: 1 }], held: true });
    const paid = await makeOrder({ lines: [{ product: p, quantity: 1 }], held: true, reservedUntil: minutesAgo(1) });
    expect((await markOrderPaid(gatewayPaid(paid.id, await pay(paid)))).ok).toBe(true);

    expect((await expireStaleOrders()).expired).toBe(0);
    expect((await db.order.findUniqueOrThrow({ where: { id: fresh.id } })).status).toBe("PENDING_PAYMENT");
    expect((await db.order.findUniqueOrThrow({ where: { id: paid.id } })).status).toBe("PAID");
    expect(await stockOf(p.id)).toBe(8);
  });

  it("a payment arriving after expiry takes the stock again if it's still there", async () => {
    const p = await makeProduct({ stock: 2 });
    const order = await makeOrder({ lines: [{ product: p, quantity: 2 }], held: true, reservedUntil: minutesAgo(1) });
    await expireStaleOrders();
    expect(await stockOf(p.id)).toBe(2);

    const res = await markOrderPaid(gatewayPaid(order.id, await pay(order)));

    expect(res).toEqual({ ok: true, alreadyPaid: false });
    expect(await stockOf(p.id)).toBe(0);
  });

  it("a payment arriving after expiry when the items sold meanwhile is refunded", async () => {
    const p = await makeProduct({ stock: 1 });
    const order = await makeOrder({ lines: [{ product: p, quantity: 1 }], held: true, reservedUntil: minutesAgo(1) });
    await expireStaleOrders();
    await db.product.update({ where: { id: p.id }, data: { stock: 0 } }); // someone else bought it

    const res = await markOrderPaid(gatewayPaid(order.id, await pay(order)));

    expect(res).toMatchObject({ ok: false, reason: "out_of_stock" });
    const refunds = await db.refund.findMany({ where: { payment: { orderId: order.id } } });
    expect(refunds).toHaveLength(1);
    expect(refunds[0]).toMatchObject({ amount: order.total, status: "processed" }); // dummy gateway refunds at once
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("EXPIRED");
  });
});
