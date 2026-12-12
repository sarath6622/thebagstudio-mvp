"use server";

import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { z } from "zod";
import { addToCartQty, setCartQty } from "@/lib/cart";
import { parseArgs, zId } from "@/lib/validate";

const MAX_QTY = 10;

export async function addToCart(productId: string, quantity = 1) {
  parseArgs(z.object({ productId: zId, quantity: z.number().int().min(1).max(MAX_QTY) }), { productId, quantity });
  const product = await db.product.findUnique({ where: { id: productId } });
  if (!product || !product.active) return { ok: false, error: "Product unavailable" };
  if (product.stock < 1) return { ok: false, error: "Out of stock" };
  await addToCartQty(productId, Math.min(quantity, product.stock));
  refresh(); // redraws this page (cart badge, login state); never revalidatePath("/", "layout") here (D-078)
  return { ok: true };
}

export async function updateCartQty(productId: string, quantity: number) {
  parseArgs(z.object({ productId: zId, quantity: z.number().int().min(0).max(MAX_QTY) }), { productId, quantity });
  await setCartQty(productId, quantity);
  refresh(); // redraws this page (cart badge, login state); never revalidatePath("/", "layout") here (D-078)
}
