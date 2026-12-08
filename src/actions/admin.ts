"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { saveImages } from "@/lib/uploads";
import { refreshRating } from "@/lib/catalog";
import { slugify } from "@/lib/utils";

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

const STATUSES = ["PENDING_PAYMENT", "PAYMENT_FAILED", "PAID", "SHIPPED", "DELIVERED", "CANCELLED"];

export async function updateOrderStatus(orderId: string, status: string) {
  await requireAdmin();
  if (!STATUSES.includes(status)) return;
  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order || order.status === status) return;
  const wasStockTaken = ["PAID", "SHIPPED", "DELIVERED"].includes(order.status);
  await db.$transaction(async (tx) => {
    // Return stock when a paid order is cancelled.
    if (status === "CANCELLED" && wasStockTaken) {
      for (const i of order.items) {
        await tx.product.update({ where: { id: i.productId }, data: { stock: { increment: i.quantity } } });
      }
    }
    await tx.order.update({ where: { id: orderId }, data: { status } });
  });
  revalidatePath("/admin/orders");
  revalidatePath(`/orders/${orderId}`);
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
