import { beforeEach, describe, expect, it } from "vitest";
import { db } from "./db";
import { TaxDataError, catchUpTaxDocuments, issueCreditNotes, issueInvoice, readDocument } from "./invoices";
import { financialYear } from "./gst";
import { makeOrder, makeProduct, resetDb } from "@/test/fixtures";

beforeEach(resetDb);

const fy = financialYear(new Date());
const issue = (orderId: string) => db.$transaction((tx) => issueInvoice(tx, orderId));

async function shippedOrder(opts: { state?: string; price?: number; quantity?: number } = {}) {
  const p = await makeProduct({ price: opts.price ?? 1180_00 });
  const o = await makeOrder({ lines: [{ product: p, quantity: opts.quantity ?? 1 }], status: "SHIPPED", reservedUntil: null });
  if (opts.state) await db.order.update({ where: { id: o.id }, data: { shipState: opts.state } });
  return { order: o, product: p };
}

async function processedRefund(orderId: string, amount: number) {
  const payment = (await db.payment.findFirst({ where: { orderId } })) ??
    (await db.payment.create({ data: { orderId, provider: "manual", amount: 1_000_000_00, status: "captured" } }));
  return db.refund.create({ data: { paymentId: payment.id, amount, reason: "Returned", status: "processed", createdBy: "system", processedAt: new Date() } });
}

describe("tax invoices (real Postgres)", () => {
  it("numbers invoices per financial year and works out CGST + SGST inside Kerala", async () => {
    const { order } = await shippedOrder();
    const inv = await issue(order.id);
    expect(inv).toMatchObject({ number: `TBS/${fy}/00001`, kind: "invoice", fy, seq: 1, taxable: 1000_00, cgst: 90_00, sgst: 90_00, igst: 0, total: 1180_00 });
    const doc = readDocument(inv);
    expect(doc).toMatchObject({ intra: true, placeOfSupply: "Kerala (32)", order: { number: order.number } });
    expect(doc.lines[0]).toMatchObject({ hsn: "4202", rate: 18, quantity: 1 });

    // Issuing again (re-ship after an undo) returns the same invoice; the next order gets the next number.
    expect((await issue(order.id)).id).toBe(inv.id);
    const { order: second } = await shippedOrder({ state: "Tamil Nadu" });
    expect(await issue(second.id)).toMatchObject({ number: `TBS/${fy}/00002`, cgst: 0, sgst: 0, igst: 180_00 });
  });

  it("refuses without an HSN code or GST rate, without using up a number", async () => {
    const { order, product } = await shippedOrder();
    await db.product.update({ where: { id: product.id }, data: { hsnCode: null } });
    await expect(issue(order.id)).rejects.toBeInstanceOf(TaxDataError);
    await db.product.update({ where: { id: product.id }, data: { hsnCode: "4202" } });
    expect((await issue(order.id)).number).toBe(`TBS/${fy}/00001`);
  });

  it("uses the tax details copied onto the order item over the product's current ones", async () => {
    const { order, product } = await shippedOrder();
    await db.orderItem.updateMany({ where: { orderId: order.id }, data: { hsnCode: "7323", gstRate: 5 } });
    await db.product.update({ where: { id: product.id }, data: { hsnCode: null, gstRate: null } });
    const doc = readDocument(await issue(order.id));
    expect(doc.lines[0]).toMatchObject({ hsn: "7323", rate: 5 });
  });

  it("gives parallel invoices distinct numbers with no gaps", async () => {
    const orders = await Promise.all(Array.from({ length: 6 }, () => shippedOrder()));
    const invs = await Promise.all(orders.map(({ order }) => issue(order.id)));
    expect(invs.map((i) => i.seq).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe("credit notes (real Postgres)", () => {
  it("issues one per processed refund on an invoiced order, in its own series, never more than the invoice", async () => {
    const { order } = await shippedOrder();
    await processedRefund(order.id, 500_00); // refunded before the invoice existed: credited once it does
    expect(await issueCreditNotes(order.id)).toBe(0);
    const inv = await issue(order.id);
    expect(await issueCreditNotes(order.id)).toBe(1);
    expect(await issueCreditNotes(order.id)).toBe(0); // idempotent

    await processedRefund(order.id, 1000_00); // only 680 left on the invoice
    await processedRefund(order.id, 100_00); // nothing left
    expect(await issueCreditNotes(order.id)).toBe(1);

    const notes = await db.invoice.findMany({ where: { kind: "credit_note" }, orderBy: { seq: "asc" } });
    expect(notes.map((n) => [n.number, n.total])).toEqual([[`CN/${fy}/00001`, 500_00], [`CN/${fy}/00002`, 680_00]]);
    expect(notes.every((n) => n.againstId === inv.id)).toBe(true);
    for (const n of notes) expect(n.taxable + n.cgst + n.sgst + n.igst).toBe(n.total);
    expect(readDocument(notes[0])).toMatchObject({ kind: "credit_note", against: { number: inv.number }, reason: "Returned" });
  });
});

describe("daily catch-up (real Postgres)", () => {
  it("invoices shipped orders that have none, then credits their refunds, and reports what it can't", async () => {
    const { order } = await shippedOrder();
    await processedRefund(order.id, 100_00);
    const { order: noHsn, product } = await shippedOrder();
    await db.product.update({ where: { id: product.id }, data: { gstRate: null } });

    const res = await catchUpTaxDocuments();
    expect(res).toMatchObject({ invoices: 1, creditNotes: 1 });
    expect(res.problems).toEqual([expect.stringContaining(noHsn.number)]);
    expect(await db.invoice.count({ where: { orderId: order.id } })).toBe(2);
  });
});
