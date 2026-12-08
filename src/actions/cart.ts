"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { addToCartQty, setCartQty } from "@/lib/cart";

export async function addToCart(productId: string, quantity = 1) {
  const product = await db.product.findUnique({ where: { id: productId } });
  if (!product || !product.active) return { ok: false, error: "Product unavailable" };
  if (product.stock < 1) return { ok: false, error: "Out of stock" };
  await addToCartQty(productId, Math.min(quantity, product.stock));
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updateCartQty(productId: string, quantity: number) {
  await setCartQty(productId, quantity);
  revalidatePath("/", "layout");
}
