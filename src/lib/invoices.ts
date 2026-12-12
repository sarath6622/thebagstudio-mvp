import "server-only";
import type { Invoice, Prisma, PrismaClient } from "@prisma/client";
import { db } from "./db";
import { business } from "@/data/business";
import { log } from "./log";
import { logOrderEvent } from "./order-events";
import {
  creditLines, documentNumber, financialYear, invoiceLines, isIntraState, stateCode, stateWithCode, totalsOf,
  type DocKind, type TaxDocument,
} from "./gst";

/**
 * Issuing GST tax invoices and credit notes (P5.2, D-082). The maths is in gst.ts; this file numbers, snapshots
 * and stores them.
 *
 * - **Invoice: when the order ships** (or is marked delivered straight from confirmed). GST wants the invoice at
 *   or before the goods leave; an order cancelled before that never gets one (its refund needs no credit note).
 *   Issued inside the same transaction as the status change, so an order is never shipped without one.
 * - **Credit note: for every processed refund on an invoiced order**, issued after the refund is confirmed.
 *   Never throws (a refund is never undone because its paperwork failed); the daily job catches up.
 * - **Numbers have no gaps:** the order row and the series counter are locked inside the transaction that
 *   creates the document, so a failure rolls the number back with it, and two requests can't share one.
 * - Each document stores what it printed (`data`), so it never changes after issue.
 */

type Tx = Prisma.TransactionClient;

/** An invoice can't be issued yet. `message` is safe to show to the admin. */
export class TaxDataError extends Error {}

const invoiceKey = (orderId: string) => `invoice:${orderId}`;
const creditKey = (refundId: string) => `credit:${refundId}`;

export const readDocument = (inv: Pick<Invoice, "data">) => inv.data as unknown as TaxDocument;

/** Serialise every document of one order (invoice + credit notes), so totals and keys are checked race-free. */
async function lockOrder(tx: Tx, orderId: string) {
  await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
}

/** The next number in a series for a financial year. The row stays locked until the transaction ends. */
async function nextSeq(tx: Tx, kind: DocKind, fy: string): Promise<number> {
  const key = `${kind}:${fy}`;
  const rows = await tx.$queryRaw<{ last: number }[]>`
    INSERT INTO "InvoiceCounter" ("key", "last") VALUES (${key}, 1)
    ON CONFLICT ("key") DO UPDATE SET "last" = "InvoiceCounter"."last" + 1
    RETURNING "last"`;
  return rows[0].last;
}

function seller(): TaxDocument["seller"] {
  return {
    brand: business.brand,
    legalName: business.legalName,
    address: business.address,
    gstin: business.gstin,
    state: business.state,
    stateCode: business.gstin?.slice(0, 2) ?? stateCode(business.state),
  };
}

/** The tax invoice of an order: the existing one, or a new one. Call inside the transaction that ships it. */
export async function issueInvoice(tx: Tx, orderId: string): Promise<Invoice> {
  await lockOrder(tx, orderId);
  const existing = await tx.invoice.findUnique({ where: { key: invoiceKey(orderId) } });
  if (existing) return existing;

  const order = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    include: { items: { orderBy: { id: "asc" }, include: { product: { select: { hsnCode: true, gstRate: true } } } } },
  });
  // The snapshot taken when it was ordered; orders from before v0.23.0 fall back to the product as it is now.
  const items = order.items.map((i) => ({ name: i.name, hsn: i.hsnCode ?? i.product.hsnCode, rate: i.gstRate ?? i.product.gstRate, price: i.price, quantity: i.quantity }));
  const missing = items.filter((i) => !i.hsn || i.rate === null).map((i) => `“${i.name}”`);
  if (missing.length) {
    throw new TaxDataError(`Add the HSN code and GST rate to ${missing.join(", ")} (Products → edit) first: the tax invoice needs them.`);
  }

  const intra = isIntraState(business.state, order.shipState);
  const lines = invoiceLines(items.map((i) => ({ ...i, rate: i.rate! })), order.shipping, intra);
  const totals = totalsOf(lines);
  if (totals.total !== order.total) throw new Error(`Invoice total ${totals.total} doesn't match order total ${order.total} (${order.number}).`);

  const issuedAt = new Date();
  const fy = financialYear(issuedAt);
  const seq = await nextSeq(tx, "invoice", fy);
  const number = documentNumber("invoice", fy, seq);
  const doc: TaxDocument = {
    v: 1,
    kind: "invoice",
    number,
    issuedAt: issuedAt.toISOString(),
    seller: seller(),
    buyer: {
      name: order.shipName,
      phone: order.shipPhone,
      address: [order.shipLine1, order.shipLine2, `${order.shipCity} ${order.shipPincode}`].filter((x): x is string => !!x),
      state: order.shipState,
      pincode: order.shipPincode,
    },
    placeOfSupply: stateWithCode(order.shipState),
    intra,
    order: { number: order.number, placedAt: order.createdAt.toISOString(), paymentMethod: order.paymentMethod },
    lines,
    totals,
  };
  const inv = await tx.invoice.create({
    data: {
      key: invoiceKey(orderId), kind: "invoice", number, fy, seq, issuedAt, orderId,
      placeOfSupply: order.shipState, ...totals, data: doc as unknown as Prisma.InputJsonValue,
    },
  });
  await logOrderEvent(tx, orderId, { actor: "system", message: `Tax invoice ${number} issued` });
  return inv;
}

/** One credit note for one processed refund (or nothing, if it has one or the invoice is used up). */
async function issueCreditNote(tx: Tx, orderId: string, refundId: string): Promise<Invoice | null> {
  await lockOrder(tx, orderId);
  if (await tx.invoice.findUnique({ where: { key: creditKey(refundId) } })) return null;
  const invoice = await tx.invoice.findUnique({ where: { key: invoiceKey(orderId) }, include: { creditNotes: { select: { total: true } } } });
  const refund = await tx.refund.findUniqueOrThrow({ where: { id: refundId } });
  if (!invoice || refund.status !== "processed") return null;
  const left = invoice.total - invoice.creditNotes.reduce((s, c) => s + c.total, 0);
  const amount = Math.min(refund.amount, left);
  if (amount <= 0) {
    log.warn("invoices", "refund not covered by a credit note: the invoice is already fully credited", { orderId, refundId, amount: refund.amount });
    return null;
  }
  if (amount < refund.amount) log.warn("invoices", "credit note capped at what's left on the invoice", { orderId, refundId, refund: refund.amount, credited: amount });

  const inv = readDocument(invoice);
  const lines = creditLines(inv.lines, amount, inv.intra);
  const totals = totalsOf(lines);
  const issuedAt = new Date();
  const fy = financialYear(issuedAt);
  const seq = await nextSeq(tx, "credit_note", fy);
  const number = documentNumber("credit_note", fy, seq);
  const doc: TaxDocument = {
    ...inv,
    kind: "credit_note",
    number,
    issuedAt: issuedAt.toISOString(),
    seller: seller(),
    against: { number: invoice.number, issuedAt: invoice.issuedAt.toISOString() },
    reason: refund.reason,
    lines,
    totals,
  };
  const cn = await tx.invoice.create({
    data: {
      key: creditKey(refundId), kind: "credit_note", number, fy, seq, issuedAt, orderId, refundId, againstId: invoice.id,
      placeOfSupply: invoice.placeOfSupply, ...totals, data: doc as unknown as Prisma.InputJsonValue,
    },
  });
  await logOrderEvent(tx, orderId, { actor: "system", message: `Credit note ${number} issued against ${invoice.number}` });
  return cn;
}

/** Credit notes for every processed refund on an invoiced order that doesn't have one yet. Never throws. */
export async function issueCreditNotes(orderId: string, client: PrismaClient = db): Promise<number> {
  try {
    const invoiced = await client.invoice.count({ where: { key: invoiceKey(orderId) } });
    if (!invoiced) return 0;
    const refunds = await client.refund.findMany({
      where: { status: "processed", creditNote: null, payment: { orderId } },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    let n = 0;
    for (const r of refunds) if (await client.$transaction((tx) => issueCreditNote(tx, orderId, r.id))) n++;
    return n;
  } catch (e) {
    log.error("invoices", "couldn't issue a credit note; the daily job will retry", { orderId }, e);
    return 0;
  }
}

/**
 * Daily (with the payment check): invoices for shipped or delivered orders that have none (orders shipped before
 * v0.23.0, or a ship that failed half-way), and credit notes for processed refunds that have none.
 */
export async function catchUpTaxDocuments(limit = 200) {
  const orders = await db.order.findMany({
    where: { status: { in: ["SHIPPED", "DELIVERED"] }, invoices: { none: { kind: "invoice" } } },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true, number: true },
  });
  let invoices = 0;
  const problems: string[] = [];
  for (const o of orders) {
    try {
      await db.$transaction((tx) => issueInvoice(tx, o.id));
      invoices++;
    } catch (e) {
      problems.push(`${o.number}: ${(e as Error).message}`);
    }
  }
  const owing = await db.refund.findMany({
    where: { status: "processed", creditNote: null, payment: { order: { invoices: { some: { kind: "invoice" } } } } },
    select: { payment: { select: { orderId: true } } },
    take: limit,
  });
  let creditNotes = 0;
  for (const orderId of new Set(owing.map((r) => r.payment.orderId))) creditNotes += await issueCreditNotes(orderId);
  if (problems.length) log.warn("invoices", "orders shipped without a tax invoice", { count: problems.length, first: problems.slice(0, 5) });
  return { invoices, creditNotes, problems };
}
