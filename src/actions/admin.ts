"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { saveImages } from "@/lib/uploads";
import { refreshRating } from "@/lib/catalog";
import { slugify, ORDER_STATUS_LABEL, REVENUE_STATUSES } from "@/lib/utils";
import { logOrderEvent } from "@/lib/order-events";
import { canTransition, isOrderStatus, transitionError } from "@/lib/order-state";
import { transitionOrder } from "@/lib/order-transition";
import { OutOfStockError, holdStock, releaseStock } from "@/lib/stock";
import { markOrderPaid } from "@/lib/mark-paid";
import { syncLedgerForStatus } from "@/lib/ledger";

export type FormState = { error?: string; ok?: boolean };

const rupees = z.coerce.number().min(0, "Price can't be negative");
const productSchema = z.object({
  name: z.string().trim().min(2, "Name is required"),
  description: z.string().trim().min(10, "Description should be at least 10 characters"),
  brand: z.string().trim().min(1).default("The Bag Studio"),
  categoryId: z.string().min(1, "Choose a category"),
  price: rupees,
  mrp: rupees,
  stock: z.coerce.number().int().min(0),
  color: z.string().trim().optional(),
  material: z.string().trim().optional(),
  capacity: z.string().trim().optional(),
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
    return { error: (e as Error).message };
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
    featured: p.featured === "on",
    active: p.active === "on",
  };

  if (id) {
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
  } else {
    await db.product.create({
      data: {
        ...data,
        slug: await uniqueSlug(p.name),
        images: { create: newImages.map((url, i) => ({ url, sortOrder: i })) },
      },
    });
  }
  revalidatePath("/", "layout");
  redirect("/admin/products");
}

export async function deleteProduct(id: string) {
  await requireAdmin();
  const ordered = await db.orderItem.count({ where: { productId: id } });
  // Keep products with order history (archive instead) so past orders stay intact.
  if (ordered) await db.product.update({ where: { id }, data: { active: false } });
  else await db.product.delete({ where: { id } });
  revalidatePath("/", "layout");
}

const categorySchema = z.object({
  name: z.string().trim().min(2, "Name is required"),
  description: z.string().trim().optional(),
  parentId: z.string().optional(),
  sortOrder: z.coerce.number().int().default(0),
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
    return { error: (e as Error).message };
  }
  const data = {
    name: c.name,
    slug,
    description: blank(c.description),
    parentId: c.parentId && c.parentId !== id ? c.parentId : null,
    sortOrder: c.sortOrder,
    ...(image ? { image } : {}),
  };
  if (id) await db.category.update({ where: { id }, data });
  else await db.category.create({ data });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteCategory(id: string): Promise<FormState> {
  await requireAdmin();
  const [products, children] = await Promise.all([
    db.product.count({ where: { categoryId: id } }),
    db.category.count({ where: { parentId: id } }),
  ]);
  if (products || children) return { error: "Move or delete its products and sub-categories first." };
  await db.category.delete({ where: { id } });
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Admin status change. `paidNote` is required when confirming an unpaid/expired order (how it was paid,
 * e.g. "Bank transfer, UTR 1234"); that path goes through markOrderPaid() like every payment (D-051).
 */
export async function updateOrderStatus(orderId: string, status: string, paidNote?: string): Promise<FormState> {
  const admin = await requireAdmin();
  if (!isOrderStatus(status)) return { error: "Unknown status" };
  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) return { error: "Order not found" };
  if (order.status === status) return { ok: true };
  if (!canTransition(order.status, status, "admin")) return { error: transitionError(order.status, status) };

  if (status === "PAID" && !REVENUE_STATUSES.includes(order.status)) {
    const res = await markOrderPaid({ orderId, amount: order.total, source: "admin", note: paidNote, adminId: admin.id });
    if (!res.ok) return { error: res.message };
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
    });
  } catch (e) {
    if (e instanceof OutOfStockError) return { error: `Not enough stock of “${e.itemName}” to confirm this order.` };
    return { error: (e as Error).message };
  }
  revalidateOrder(orderId);
  return { ok: true };
}

const shippingSchema = z.object({
  courier: z.string().trim().max(60).optional(),
  trackingNumber: z.string().trim().max(80).optional(),
  markShipped: z.literal("on").optional(),
});

/** Save courier + tracking number; optionally move a confirmed order to Shipped. */
export async function updateShipping(orderId: string, _: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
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
      if (ship) await transitionOrder(tx, { orderId, from: order.status, to: "SHIPPED", actor: "admin" });
    });
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidateOrder(orderId);
  return { ok: true };
}

export async function saveAdminNote(orderId: string, _: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const note = String(form.get("note") ?? "").trim().slice(0, 2000);
  await db.order.update({ where: { id: orderId }, data: { adminNote: note || null } });
  revalidatePath(`/admin/orders/${orderId}`);
  return { ok: true };
}

export async function updateStock(productId: string, stock: number): Promise<FormState> {
  await requireAdmin();
  if (!Number.isInteger(stock) || stock < 0 || stock > 100_000) return { error: "Enter a whole number, 0 or more" };
  await db.product.update({ where: { id: productId }, data: { stock } });
  revalidatePath("/", "layout");
  return { ok: true };
}

function revalidateOrder(orderId: string) {
  revalidatePath("/admin", "layout");
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/orders");
}

export async function setReviewHidden(reviewId: string, hidden: boolean) {
  await requireAdmin();
  const review = await db.review.update({ where: { id: reviewId }, data: { hidden }, include: { product: true } });
  await refreshRating(review.productId);
  revalidatePath(`/products/${review.product.slug}`);
  revalidatePath("/admin/reviews");
  revalidatePath("/community");
}

export async function deleteReview(reviewId: string) {
  await requireAdmin();
  const review = await db.review.delete({ where: { id: reviewId }, include: { product: true } });
  await refreshRating(review.productId);
  revalidatePath(`/products/${review.product.slug}`);
  revalidatePath("/admin/reviews");
  revalidatePath("/community");
}

export type BulkResult = { ok?: boolean; error?: string; message?: string };
const MAX_BULK = 200;

/** Apply one status to many orders. Each order goes through the same rules as a single change. */
export async function bulkOrderStatus(ids: string[], status: string, paidNote?: string): Promise<BulkResult> {
  await requireAdmin();
  let done = 0;
  const failed: string[] = [];
  for (const id of ids.slice(0, MAX_BULK)) {
    const res = await updateOrderStatus(id, status, paidNote);
    if (res.error) {
      const o = await db.order.findUnique({ where: { id }, select: { number: true } });
      failed.push(`${o?.number ?? id}: ${res.error}`);
    } else done++;
  }
  const label = ORDER_STATUS_LABEL[status] ?? status;
  return {
    ok: failed.length === 0,
    message: `${done} ${done === 1 ? "order" : "orders"} marked ${label.toLowerCase()}${failed.length ? `, ${failed.length} skipped` : ""}.`,
    error: failed.length ? `Some orders were skipped:\n${failed.slice(0, 8).join("\n")}` : undefined,
  };
}

export async function setProductFlag(id: string, field: "active" | "featured", value: boolean): Promise<FormState> {
  await requireAdmin();
  await db.product.update({ where: { id }, data: { [field]: value } });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function bulkProducts(ids: string[], op: "show" | "hide" | "feature" | "unfeature" | "delete"): Promise<BulkResult> {
  await requireAdmin();
  const where = { id: { in: ids.slice(0, MAX_BULK) } };
  if (op === "delete") {
    let deleted = 0, archived = 0;
    for (const id of where.id.in) {
      const ordered = await db.orderItem.count({ where: { productId: id } });
      if (ordered) { await db.product.update({ where: { id }, data: { active: false } }); archived++; }
      else { await db.product.delete({ where: { id } }); deleted++; }
    }
    revalidatePath("/", "layout");
    return { ok: true, message: `${deleted} deleted${archived ? `, ${archived} hidden instead (they have orders)` : ""}.` };
  }
  const data = { show: { active: true }, hide: { active: false }, feature: { featured: true }, unfeature: { featured: false } }[op];
  const r = await db.product.updateMany({ where, data });
  revalidatePath("/", "layout");
  return { ok: true, message: `${r.count} ${r.count === 1 ? "product" : "products"} updated.` };
}

export async function bulkReviews(ids: string[], op: "show" | "hide" | "delete"): Promise<BulkResult> {
  await requireAdmin();
  const list = ids.slice(0, MAX_BULK);
  const reviews = await db.review.findMany({ where: { id: { in: list } }, select: { productId: true } });
  if (op === "delete") await db.review.deleteMany({ where: { id: { in: list } } });
  else await db.review.updateMany({ where: { id: { in: list } }, data: { hidden: op === "hide" } });
  for (const pid of new Set(reviews.map((r) => r.productId))) await refreshRating(pid);
  revalidatePath("/", "layout");
  return { ok: true, message: `${reviews.length} ${reviews.length === 1 ? "review" : "reviews"} ${op === "delete" ? "deleted" : op === "hide" ? "hidden" : "shown"}.` };
}
