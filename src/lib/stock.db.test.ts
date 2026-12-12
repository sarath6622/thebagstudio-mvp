import { beforeEach, describe, expect, it } from "vitest";
import { db } from "./db";
import { OutOfStockError, holdStock, releaseStock } from "./stock";
import { makeOrder, makeProduct, resetDb, stockOf } from "@/test/fixtures";

beforeEach(resetDb);

const hold = (order: { id: string; items: { productId: string; name: string; quantity: number }[] }) =>
  db.$transaction((tx) => holdStock(tx, order.id, order.items));
const release = (order: { id: string; items: { productId: string; name: string; quantity: number }[] }) =>
  db.$transaction((tx) => releaseStock(tx, order.id, order.items));

describe("holdStock / releaseStock (real Postgres)", () => {
  it("takes stock once and gives it back once", async () => {
    const p = await makeProduct({ stock: 5 });
    const order = await makeOrder({ lines: [{ product: p, quantity: 2 }] });

    expect(await hold(order)).toBe(true);
    expect(await hold(order)).toBe(false); // a second path (payment, admin) can't take it again
    expect(await stockOf(p.id)).toBe(3);

    expect(await release(order)).toBe(true);
    expect(await release(order)).toBe(false); // cancel + expiry can't both give it back
    expect(await stockOf(p.id)).toBe(5);
  });

  it("an order that can't be filled takes nothing, not even the items that were in stock", async () => {
    const plenty = await makeProduct({ stock: 10 });
    const scarce = await makeProduct({ stock: 1, name: "Last bottle" });
    const order = await makeOrder({ lines: [{ product: plenty, quantity: 2 }, { product: scarce, quantity: 2 }] });

    await expect(hold(order)).rejects.toThrow(OutOfStockError);
    await expect(hold(order)).rejects.toThrow(/Last bottle/);
    expect(await stockOf(plenty.id)).toBe(10);
    expect(await stockOf(scarce.id)).toBe(1);
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).stockReserved).toBe(false);
  });

  it("orders racing for the last items: exactly the available stock is sold, never below zero", async () => {
    const p = await makeProduct({ stock: 3 });
    const orders = await Promise.all(Array.from({ length: 6 }, () => makeOrder({ lines: [{ product: p, quantity: 1 }] })));

    const results = await Promise.allSettled(orders.map(hold));

    expect(results.filter((r) => r.status === "fulfilled" && r.value === true)).toHaveLength(3);
    expect(results.filter((r) => r.status === "rejected" && r.reason instanceof OutOfStockError)).toHaveLength(3);
    expect(await stockOf(p.id)).toBe(0);
    expect(await db.order.count({ where: { stockReserved: true } })).toBe(3);
  });

  it("the same order held from two places at once takes stock only once", async () => {
    const p = await makeProduct({ stock: 5 });
    const order = await makeOrder({ lines: [{ product: p, quantity: 2 }] });

    const results = await Promise.all([hold(order), hold(order), hold(order)]);

    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await stockOf(p.id)).toBe(3);
  });
});
