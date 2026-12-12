"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { hasRecentStepUp, requireAdmin } from "@/lib/auth";
import { saveImages, uploadErrorMessage } from "@/lib/uploads";
import { refreshRating } from "@/lib/catalog";
import { catalogChanged, reviewsChanged } from "@/lib/storefront";
import { slugify, ORDER_STATUS_LABEL, REVENUE_STATUSES } from "@/lib/utils";
import { logOrderEvent } from "@/lib/order-events";
import { canTransition, isOrderStatus, transitionError } from "@/lib/order-state";
import { transitionOrder } from "@/lib/order-transition";
import { OutOfStockError, holdStock, releaseStock } from "@/lib/stock";
import { markOrderPaid } from "@/lib/mark-paid";
import { RefundError, requestRefund, syncLedgerForStatus } from "@/lib/ledger";
import { MANUAL_PROVIDERS, recordManualRefund, retryRefund, sendPendingRefunds, sendRefund } from "@/lib/refunds";
import { reconcilePayments } from "@/lib/reconcile";
import { issueInvoice } from "@/lib/invoices";
import { GST_RATES, validHsn } from "@/lib/gst";
import { audit } from "@/lib/audit";
import { changes, describeChanges } from "@/lib/audit-diff";
import { formatINR } from "@/lib/money";
import { parseArgs, zId, zIds, zNote } from "@/lib/validate";

/** `warning`: it worked, but something needs the admin's attention (shown, without undoing the change). */
export type FormState = { error?: string; ok?: boolean; warning?: string; needsCode?: boolean };

/**
 * Risky actions (money out, deletes, exports, admin management) need the authenticator code entered in the
 * last 5 minutes (D-060). Without it they answer this, and the admin's browser asks for the code and retries.
 */
const NEEDS_CODE = { needsCode: true, error: "Enter your authenticator code to continue." } as const;

/** Cancelling refunds captured online payments: that's money out, so it needs the code. */
async function cancelMovesMoney(orderIds: string[]) {
  const n = await db.payment.count({ where: { orderId: { in: orderIds }, status: "captured", provider: { notIn: MANUAL_PROVIDERS } } });
  return n > 0;
}

const rupees = z.coerce.number().min(0, "Price can't be negative").max(1_000_000, "Price looks too high");
const productSchema = z.object({
  id: zId.optional().or(z.literal("")),
  name: z.string().trim().min(2, "Name is required").max(120, "Name is too long (120 characters max)"),
  description: z.string().trim().min(10, "Description should be at least 10 characters").max(5000, "Description is too long"),
  brand: z.string().trim().min(1).max(60).default("The Bag Studio"),
  categoryId: z.string().min(1, "Choose a category").max(64),
  price: rupees,
  mrp: rupees,
  stock: z.coerce.number().int().min(0).max(100_000),
  color: z.string().trim().max(60).optional(),
  material: z.string().trim().max(60).optional(),
  capacity: z.string().trim().max(60).optional(),
  hsnCode: z.string().trim().max(8).refine((s) => s === "" || validHsn(s), "HSN code should be 4, 6 or 8 digits").optional(),
  gstRate: z.enum(["", ...GST_RATES.map(String)] as [string, ...string[]], { message: "Choose a GST rate" }).optional(),
  featured: z.literal("on").optional(),
  active: z.literal("on").optional(),
});

const blank = (s?: string) => (s && s.length ? s : null);

async function uniqueSlug(name: string, excludeId?: string) {
  const base = slugify(name) || "product";
  let slug = base;
  for (let i = 2; ; i++) {
    const clash = await db.product.findUnique({ where: { slug } });
    if (!clash || clash.id === excludeId) return slug;
    slug = `${base}-${i}`;
  }
}

export async function saveProduct(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const id = (form.get("id") as string) || undefined;
  const parsed = productSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const p = parsed.data;
  const mrp = Math.max(p.mrp, p.price);

  let newImages: string[] = [];
  try {
    newImages = await saveImages(form.getAll("images") as File[], 8);
  } catch (e) {
    return { error: uploadErrorMessage(e) };
  }
  const removeIds = form.getAll("removeImage") as string[];

  const data = {
    name: p.name,
    description: p.description,
    brand: p.brand,
    categoryId: p.categoryId,
    price: Math.round(p.price * 100),
    mrp: Math.round(mrp * 100),
    stock: p.stock,
    color: blank(p.color),
    material: blank(p.material),
    capacity: blank(p.capacity),
    hsnCode: blank(p.hsnCode),
    gstRate: p.gstRate ? Number(p.gstRate) : null,
    featured: p.featured === "on",
    active: p.active === "on",
  };

  const imageNote = [newImages.length && `${newImages.length} photo(s) added`, removeIds.length && `${removeIds.length} removed`].filter(Boolean).join(", ");
  if (id) {
    const before = await db.product.findUnique({ where: { id }, select: { name: true, description: true, brand: true, categoryId: true, price: true, mrp: true, stock: true, color: true, material: true, capacity: true, hsnCode: true, gstRate: true, featured: true, active: true } });
    if (!before) return { error: "Product not found." };
    if (removeIds.length) await db.productImage.deleteMany({ where: { id: { in: removeIds }, productId: id } });
    const count = await db.productImage.count({ where: { productId: id } });
    await db.product.update({
      where: { id },
      data: {
        ...data,
        slug: await uniqueSlug(p.name, id),
        images: { create: newImages.map((url, i) => ({ url, sortOrder: count + i })) },
      },
    });
    const diff = changes(before, data);
    await audit({
      action: "product.update", entity: "product", entityId: id,
      summary: `Edited “${data.name}”: ${[diff && describeChanges(diff), imageNote].filter(Boolean).join("; ") || "saved without changes"}`,
      before: diff?.before, after: diff?.after,
    });
  } else {
    const created = await db.product.create({
      data: {
        ...data,
        slug: await uniqueSlug(p.name),
        images: { create: newImages.map((url, i) => ({ url, sortOrder: i })) },
      },
    });
    await audit({ action: "product.create", entity: "product", entityId: created.id, summary: `Added product “${data.name}” at ${formatINR(data.price)}, stock ${data.stock}`, after: data });
  }
  catalogChanged();
  redirect("/admin/products");
}

export async function deleteProduct(id: string): Promise<FormState> {
  await requireAdmin();
  parseArgs(zId, id, "product id");
  if (!(await hasRecentStepUp())) return NEEDS_CODE;
  const product = await db.product.findUnique({ where: { id }, select: { name: true, price: true, stock: true, active: true } });
  if (!product) return { error: "Product not found." };
  const ordered = await db.orderItem.count({ where: { productId: id } });
  // Keep products with order history (archive instead) so past orders stay intact.
  if (ordered) await db.product.update({ where: { id }, data: { active: false } });
  else await db.product.delete({ where: { id } });
  await audit(
    ordered
      ? { action: "product.archive", entity: "product", entityId: id, summary: `Hid “${product.name}” from the store (it has orders, so it wasn't deleted)`, before: { active: product.active }, after: { active: false } }
      : { action: "product.delete", entity: "product", entityId: id, summary: `Deleted product “${product.name}”`, before: product },
  );
  catalogChanged();
  return { ok: true };
}

const categorySchema = z.object({
  id: zId.optional().or(z.literal("")),
  name: z.string().trim().min(2, "Name is required").max(60, "Name is too long"),
  description: z.string().trim().max(500).optional(),
  parentId: z.string().max(64).optional(),
  sortOrder: z.coerce.number().int().min(-1000).max(1000).default(0),
});

export async function saveCategory(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const id = (form.get("id") as string) || undefined;
  const parsed = categorySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const c = parsed.data;
  const slug = slugify(c.name);
  const clash = await db.category.findUnique({ where: { slug } });
  if (clash && clash.id !== id) return { error: "A category with this name already exists" };
  let image: string | undefined;
  try {
    image = (await saveImages(form.getAll("image") as File[], 1))[0];
  } catch (e) {
    return { error: uploadErrorMessage(e) };
  }
  const data = {
    name: c.name,
    slug,
    description: blank(c.description),
    parentId: c.parentId && c.parentId !== id ? c.parentId : null,
    sortOrder: c.sortOrder,
    ...(image ? { image } : {}),
  };
  if (id) {
    const before = await db.category.findUnique({ where: { id }, select: { name: true, slug: true, description: true, parentId: true, sortOrder: true, image: true } });
    if (!before) return { error: "Category not found." };
    await db.category.update({ where: { id }, data });
    const diff = changes(before, data);
    await audit({ action: "category.update", entity: "category", entityId: id, summary: `Edited category “${data.name}”: ${describeChanges(diff)}`, before: diff?.before, after: diff?.after });
  } else {
    const created = await db.category.create({ data });
    await audit({ action: "category.create", entity: "category", entityId: created.id, summary: `Added category “${data.name}”`, after: data });
  }
  catalogChanged();
  return { ok: true };
}

export async function deleteCategory(id: string): Promise<FormState> {
  await requireAdmin();
  parseArgs(zId, id, "category id");
  const [products, children] = await Promise.all([
    db.product.count({ where: { categoryId: id } }),
    db.category.count({ where: { parentId: id } }),
  ]);
  if (products || children) return { error: "Move or delete its products and sub-categories first." };
  const cat = await db.category.delete({ where: { id } });
  await audit({ action: "category.delete", entity: "category", entityId: id, summary: `Deleted category “${cat.name}”`, before: { name: cat.name, slug: cat.slug } });
  catalogChanged();
  return { ok: true };
}

/**
 * Admin status change. `paidNote` is required when confirming an unpaid/expired order (how it was paid,
 * e.g. "Bank transfer, UTR 1234"); that path goes through markOrderPaid() like every payment (D-051).
 */
export async function updateOrderStatus(orderId: string, status: string, paidNote?: string): Promise<FormState> {
  const admin = await requireAdmin();
  parseArgs(z.object({ orderId: zId, paidNote: zNote.optional() }), { orderId, paidNote });
  if (!isOrderStatus(status)) return { error: "Unknown status" };
  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) return { error: "Order not found" };
  if (order.status === status) return { ok: true };
  if (!canTransition(order.status, status, "admin")) return { error: transitionError(order.status, status) };
  if (status === "CANCELLED" && (await cancelMovesMoney([orderId])) && !(await hasRecentStepUp())) return NEEDS_CODE;

  if (status === "PAID" && !REVENUE_STATUSES.includes(order.status)) {
    const res = await markOrderPaid({ orderId, amount: order.total, source: "admin", note: paidNote, adminId: admin.id });
    if (!res.ok) return { error: res.message };
    await auditStatus(order, status, `paid by hand: ${paidNote ?? "no note"}`);
    revalidateOrder(orderId);
    return { ok: true };
  }

  try {
    await db.$transaction(async (tx) => {
      // Guarded: if the order changed since we read it, this throws and nothing below runs.
      await transitionOrder(tx, { orderId, from: order.status, to: status, actor: "admin" });
      // Stock (D-050): paid orders must hold it (no-op if this one already does); cancelling gives back whatever it holds.
      if (REVENUE_STATUSES.includes(status)) await holdStock(tx, orderId, order.items);
      if (status === "CANCELLED" && (await releaseStock(tx, orderId, order.items))) {
        await logOrderEvent(tx, orderId, { actor: "admin", message: "Stock returned" });
      }
      // Money (D-052): delivered COD is collected; cancelling voids uncollected COD and refunds captured payments.
      await syncLedgerForStatus(tx, orderId, status, admin.id);
      // GST (D-082): the tax invoice is issued as the goods leave; no invoice, no shipping.
      if (status === "SHIPPED" || status === "DELIVERED") await issueInvoice(tx, orderId);
    });
  } catch (e) {
    if (e instanceof OutOfStockError) return { error: `Not enough stock of “${e.itemName}” to confirm this order.` };
    return { error: (e as Error).message };
  }
  await auditStatus(order, status);
  // Cancelled with online payments: send their refunds now (after the transaction, D-057).
  if (status === "CANCELLED") {
    const sent = await sendPendingRefunds(orderId);
    revalidateOrder(orderId);
    if (sent.errors.length) return { ok: true, warning: `Order cancelled, but a refund couldn't be sent: ${sent.errors[0]} Retry it from the Payment box.` };
    return { ok: true };
  }
  revalidateOrder(orderId);
  return { ok: true };
}

async function auditStatus(order: { id: string; number: string; status: string; total: number }, to: string, note?: string) {
  const label = (s: string) => ORDER_STATUS_LABEL[s] ?? s;
  await audit({
    action: "order.status", entity: "order", entityId: order.id,
    summary: `Order ${order.number} (${formatINR(order.total)}): ${label(order.status)} → ${label(to)}${note ? ` (${note})` : ""}`,
    before: { status: order.status }, after: { status: to },
  });
}

const shippingSchema = z.object({
  courier: z.string().trim().max(60).optional(),
  trackingNumber: z.string().trim().max(80).optional(),
  markShipped: z.literal("on").optional(),
});

/** Save courier + tracking number; optionally move a confirmed order to Shipped. */
export async function updateShipping(orderId: string, _: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  parseArgs(zId, orderId, "order id");
  const parsed = shippingSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { courier, trackingNumber, markShipped } = parsed.data;
  const order = await db.order.findUnique({ where: { id: orderId } });
  if (!order) return { error: "Order not found" };
  const ship = markShipped === "on" && canTransition(order.status, "SHIPPED", "admin");
  if (ship && !trackingNumber) return { error: "Add the tracking number before marking it shipped." };
  const changed = (courier || null) !== order.courier || (trackingNumber || null) !== order.trackingNumber;
  try {
    await db.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: { courier: blank(courier), trackingNumber: blank(trackingNumber) },
      });
      if (changed && trackingNumber) {
        await logOrderEvent(tx, orderId, { actor: "admin", message: `Tracking: ${[courier, trackingNumber].filter(Boolean).join(" · ")}` });
      }
      if (ship) {
        await transitionOrder(tx, { orderId, from: order.status, to: "SHIPPED", actor: "admin" });
        await issueInvoice(tx, orderId); // GST (D-082)
      }
    });
  } catch (e) {
    return { error: (e as Error).message };
  }
  if (changed || ship) {
    const diff = changes({ courier: order.courier, trackingNumber: order.trackingNumber }, { courier: blank(courier), trackingNumber: blank(trackingNumber) });
    await audit({
      action: "order.shipping", entity: "order", entityId: orderId,
      summary: `Order ${order.number}: ${[diff && describeChanges(diff), ship && "marked shipped"].filter(Boolean).join("; ")}`,
      before: { ...diff?.before, ...(ship ? { status: order.status } : {}) }, after: { ...diff?.after, ...(ship ? { status: "SHIPPED" } : {}) },
    });
  }
  revalidateOrder(orderId);
  return { ok: true };
}

export async function saveAdminNote(orderId: string, _: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  parseArgs(zId, orderId, "order id");
  const note = String(form.get("note") ?? "").trim().slice(0, 2000);
  const before = await db.order.findUnique({ where: { id: orderId }, select: { number: true, adminNote: true } });
  if (!before) return { error: "Order not found" };
  await db.order.update({ where: { id: orderId }, data: { adminNote: note || null } });
  if ((before.adminNote ?? "") !== note) {
    await audit({ action: "order.note", entity: "order", entityId: orderId, summary: `Order ${before.number}: admin note ${note ? "updated" : "cleared"}`, before: { adminNote: before.adminNote }, after: { adminNote: note || null } });
  }
  revalidatePath(`/admin/orders/${orderId}`);
  return { ok: true };
}

export async function updateStock(productId: string, stock: number): Promise<FormState> {
  await requireAdmin();
  parseArgs(zId, productId, "product id");
  if (!Number.isInteger(stock) || stock < 0 || stock > 100_000) return { error: "Enter a whole number, 0 or more" };
  const before = await db.product.findUnique({ where: { id: productId }, select: { name: true, stock: true } });
  if (!before) return { error: "Product not found." };
  await db.product.update({ where: { id: productId }, data: { stock } });
  if (before.stock !== stock) {
    await audit({ action: "product.stock", entity: "product", entityId: productId, summary: `Stock of “${before.name}”: ${before.stock} → ${stock}`, before: { stock: before.stock }, after: { stock } });
  }
  catalogChanged();
  return { ok: true };
}

function revalidateOrder(orderId: string) {
  revalidatePath("/admin", "layout");
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/orders");
}

export async function setReviewHidden(reviewId: string, hidden: boolean) {
  await requireAdmin();
  parseArgs(z.object({ reviewId: zId, hidden: z.boolean() }), { reviewId, hidden });
  const review = await db.review.update({ where: { id: reviewId }, data: { hidden }, include: { product: true, user: { select: { name: true, phone: true } } } });
  await audit({ action: hidden ? "review.hide" : "review.show", entity: "review", entityId: reviewId, summary: `${hidden ? "Hid" : "Showed"} a ${review.rating}★ review by ${review.user.name ?? review.user.phone} on “${review.product.name}”`, after: { hidden } });
  await refreshRating(review.productId);
  reviewsChanged();
  revalidatePath("/admin/reviews");
}

export async function deleteReview(reviewId: string): Promise<FormState> {
  await requireAdmin();
  parseArgs(zId, reviewId, "review id");
  if (!(await hasRecentStepUp())) return NEEDS_CODE;
  const review = await db.review.delete({ where: { id: reviewId }, include: { product: true, user: { select: { name: true, phone: true } } } });
  await audit({
    action: "review.delete", entity: "review", entityId: reviewId,
    summary: `Deleted a ${review.rating}★ review by ${review.user.name ?? review.user.phone} on “${review.product.name}”`,
    before: { rating: review.rating, title: review.title, body: review.body, userId: review.userId, productId: review.productId },
  });
  await refreshRating(review.productId);
  reviewsChanged();
  revalidatePath("/admin/reviews");
  return { ok: true };
}

export type BulkResult = { ok?: boolean; error?: string; message?: string; needsCode?: boolean };
const MAX_BULK = 200;

/** Apply one status to many orders. Each order goes through the same rules as a single change. */
export async function bulkOrderStatus(ids: string[], status: string, paidNote?: string): Promise<BulkResult> {
  await requireAdmin();
  parseArgs(z.object({ ids: zIds, paidNote: zNote.optional() }), { ids, paidNote });
  if (!isOrderStatus(status)) return { error: "Unknown status" };
  if (status === "CANCELLED" && (await cancelMovesMoney(ids.slice(0, MAX_BULK))) && !(await hasRecentStepUp())) return NEEDS_CODE;
  let done = 0;
  const failed: string[] = [];
  for (const id of ids.slice(0, MAX_BULK)) {
    const res = await updateOrderStatus(id, status, paidNote);
    if (res.error || res.warning) {
      const o = await db.order.findUnique({ where: { id }, select: { number: true } });
      failed.push(`${o?.number ?? id}: ${res.error ?? res.warning}`);
    }
    if (!res.error) done++;
  }
  const label = ORDER_STATUS_LABEL[status] ?? status;
  return {
    ok: failed.length === 0,
    message: `${done} ${done === 1 ? "order" : "orders"} marked ${label.toLowerCase()}${failed.length ? `, ${failed.length} need a look` : ""}.`,
    error: failed.length ? `Some orders need a look:\n${failed.slice(0, 8).join("\n")}` : undefined,
  };
}

export async function setProductFlag(id: string, field: "active" | "featured", value: boolean): Promise<FormState> {
  await requireAdmin();
  // `field` becomes a column name: only these two (D-064).
  parseArgs(z.object({ id: zId, field: z.enum(["active", "featured"]), value: z.boolean() }), { id, field, value });
  const p = await db.product.update({ where: { id }, data: { [field]: value }, select: { name: true } });
  await audit({ action: `product.${field}`, entity: "product", entityId: id, summary: `“${p.name}”: ${field === "active" ? (value ? "shown in store" : "hidden from store") : value ? "featured" : "no longer featured"}`, after: { [field]: value } });
  catalogChanged();
  return { ok: true };
}

export async function bulkProducts(ids: string[], op: "show" | "hide" | "feature" | "unfeature" | "delete"): Promise<BulkResult> {
  await requireAdmin();
  parseArgs(z.object({ ids: zIds, op: z.enum(["show", "hide", "feature", "unfeature", "delete"]) }), { ids, op });
  if (op === "delete" && !(await hasRecentStepUp())) return NEEDS_CODE;
  const where = { id: { in: ids.slice(0, MAX_BULK) } };
  if (op === "delete") {
    let deleted = 0, archived = 0;
    for (const id of where.id.in) {
      const ordered = await db.orderItem.count({ where: { productId: id } });
      if (ordered) { await db.product.update({ where: { id }, data: { active: false } }); archived++; }
      else { await db.product.delete({ where: { id } }); deleted++; }
    }
    await audit({ action: "product.bulk_delete", entity: "product", summary: `Bulk delete: ${deleted} products deleted${archived ? `, ${archived} hidden instead (they have orders)` : ""}`, before: { ids: where.id.in } });
    catalogChanged();
    return { ok: true, message: `${deleted} deleted${archived ? `, ${archived} hidden instead (they have orders)` : ""}.` };
  }
  const data = { show: { active: true }, hide: { active: false }, feature: { featured: true }, unfeature: { featured: false } }[op];
  const r = await db.product.updateMany({ where, data });
  const verb = { show: "shown in store", hide: "hidden from store", feature: "featured", unfeature: "unfeatured" }[op];
  await audit({ action: `product.bulk_${op}`, entity: "product", summary: `Bulk: ${r.count} ${r.count === 1 ? "product" : "products"} ${verb}`, after: { ids: where.id.in, ...data } });
  catalogChanged();
  return { ok: true, message: `${r.count} ${r.count === 1 ? "product" : "products"} updated.` };
}

export async function bulkReviews(ids: string[], op: "show" | "hide" | "delete"): Promise<BulkResult> {
  await requireAdmin();
  parseArgs(z.object({ ids: zIds, op: z.enum(["show", "hide", "delete"]) }), { ids, op });
  if (op === "delete" && !(await hasRecentStepUp())) return NEEDS_CODE;
  const list = ids.slice(0, MAX_BULK);
  const reviews = await db.review.findMany({ where: { id: { in: list } }, select: { id: true, productId: true, rating: true, body: true, userId: true } });
  if (op === "delete") await db.review.deleteMany({ where: { id: { in: list } } });
  else await db.review.updateMany({ where: { id: { in: list } }, data: { hidden: op === "hide" } });
  await audit({
    action: `review.bulk_${op}`, entity: "review",
    summary: `Bulk: ${reviews.length} ${reviews.length === 1 ? "review" : "reviews"} ${op === "delete" ? "deleted" : op === "hide" ? "hidden" : "shown"}`,
    ...(op === "delete" ? { before: { reviews } } : { after: { ids: reviews.map((r) => r.id), hidden: op === "hide" } }),
  });
  for (const pid of new Set(reviews.map((r) => r.productId))) await refreshRating(pid);
  reviewsChanged();
  return { ok: true, message: `${reviews.length} ${reviews.length === 1 ? "review" : "reviews"} ${op === "delete" ? "deleted" : op === "hide" ? "hidden" : "shown"}.` };
}

// ── Refunds (D-057) ──────────────────────────────────────────────────────────

const refundSchema = z.object({
  // Rupees as typed (e.g. "499" or "499.50"); stored in paise.
  amount: z.string().trim().regex(/^\d{1,7}(\.\d{1,2})?$/, "Enter the amount in rupees, e.g. 499 or 499.50"),
  reason: z.string().trim().min(3, "Add a reason (the customer may see it)").max(200),
});

/**
 * Refund all or part of a payment. Online payments go back through the gateway right away; cash and
 * hand-confirmed payments are recorded as paid back by the shop (it hands the money back itself).
 */
export async function refundPayment(paymentId: string, _: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  parseArgs(zId, paymentId, "payment id");
  if (!(await hasRecentStepUp())) return NEEDS_CODE;
  const parsed = refundSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const amount = Math.round(Number(parsed.data.amount) * 100);
  const payment = await db.payment.findUnique({ where: { id: paymentId }, select: { orderId: true, provider: true, order: { select: { number: true } } } });
  if (!payment) return { error: "Payment not found." };
  let refund;
  try {
    refund = await requestRefund(db, { paymentId, orderId: payment.orderId, reason: parsed.data.reason, createdBy: admin.id, actor: "admin", amount });
  } catch (e) {
    if (e instanceof RefundError) return { error: e.message };
    throw e;
  }
  if (!refund) return { error: "Nothing left to refund on this payment." };
  const manual = MANUAL_PROVIDERS.includes(payment.provider);
  const res = manual ? await recordManualRefund(refund.id, parsed.data.reason) : await sendRefund(refund.id);
  await audit({
    action: "refund.create", entity: "payment", entityId: paymentId,
    summary: `Refund of ${formatINR(amount)} on order ${payment.order.number}${manual ? " (cash, paid back by the shop)" : ""}: ${parsed.data.reason}${res.ok ? "" : ` (not sent: ${res.error})`}`,
    after: { refundId: refund.id, amount, reason: parsed.data.reason, provider: payment.provider, sent: res.ok },
  });
  revalidateOrder(payment.orderId);
  if (!res.ok) return { ok: true, warning: `Refund recorded but not sent: ${res.error} Retry it from the Payment box.` };
  return { ok: true };
}

/** Send a refund that hasn't gone out yet, or try a failed one again. */
export async function retryRefundAction(refundId: string): Promise<FormState> {
  await requireAdmin();
  parseArgs(zId, refundId, "refund id");
  if (!(await hasRecentStepUp())) return NEEDS_CODE;
  const r = await db.refund.findUnique({ where: { id: refundId }, select: { amount: true, payment: { select: { id: true, orderId: true, order: { select: { number: true } } } } } });
  if (!r) return { error: "Refund not found." };
  const res = await retryRefund(refundId);
  await audit({ action: "refund.retry", entity: "payment", entityId: r.payment.id, summary: `Sent again: refund of ${formatINR(r.amount)} on order ${r.payment.order.number}${res.ok ? "" : ` (failed: ${res.error})`}`, after: { refundId, ok: res.ok } });
  revalidateOrder(r.payment.orderId);
  return res.ok ? { ok: true } : { error: res.error };
}

/** A refund of cash / hand-confirmed money that the shop has now paid back itself. */
export async function markRefundPaidBack(refundId: string, note: string): Promise<FormState> {
  await requireAdmin();
  parseArgs(z.object({ refundId: zId, note: zNote }), { refundId, note });
  const text = note.trim().slice(0, 200);
  if (text.length < 3) return { error: "Say how it was paid back, e.g. Cash at the shop · UPI ref 1234" };
  const r = await db.refund.findUnique({ where: { id: refundId }, select: { amount: true, payment: { select: { id: true, orderId: true, order: { select: { number: true } } } } } });
  if (!r) return { error: "Refund not found." };
  try {
    await recordManualRefund(refundId, text);
  } catch (e) {
    if (e instanceof RefundError) return { error: e.message };
    throw e;
  }
  await audit({ action: "refund.paid_back", entity: "payment", entityId: r.payment.id, summary: `Marked paid back: ${formatINR(r.amount)} on order ${r.payment.order.number} (${text})`, after: { refundId, note: text } });
  revalidateOrder(r.payment.orderId);
  return { ok: true };
}

// ── Payment check (D-058) ────────────────────────────────────────────────────

/** Run the payment check now (the same as the daily job). */
export async function runPaymentCheck(): Promise<FormState & { summary?: string }> {
  await requireAdmin();
  const run = await reconcilePayments({ trigger: "admin" });
  await audit({ action: "payments.check", entity: "payment", summary: run.error ? `Ran the payment check: it stopped (${run.error})` : `Ran the payment check: ${run.checked} payments, ${run.fixed} fixed, ${run.issues} new issues` });
  revalidatePath("/admin", "layout");
  if (run.error) return { error: `The check stopped: ${run.error}` };
  return { ok: true, summary: `Checked ${run.checked} payments · ${run.fixed} fixed · ${run.issues} new issues.` };
}

/** The shop has looked into an issue: close it, with what they did. */
export async function resolvePaymentIssue(id: string, note: string): Promise<FormState> {
  const admin = await requireAdmin();
  parseArgs(z.object({ id: zId, note: zNote }), { id, note });
  const text = note.trim().slice(0, 300);
  if (text.length < 3) return { error: "Add a note saying what you did." };
  const issue = await db.paymentIssue.findUnique({ where: { id }, select: { message: true } });
  const res = await db.paymentIssue.updateMany({ where: { id, status: "open" }, data: { status: "resolved", resolvedNote: text, resolvedBy: admin.id, resolvedAt: new Date() } });
  if (res.count) await audit({ action: "payments.resolve_issue", entity: "payment", entityId: id, summary: `Resolved a payment issue: ${text} (${issue?.message ?? ""})` });
  revalidatePath("/admin", "layout");
  return { ok: true };
}
