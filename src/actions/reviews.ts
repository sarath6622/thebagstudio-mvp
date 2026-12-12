"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { saveImages, uploadErrorMessage } from "@/lib/uploads";
import { hitLimit, tryAgainIn } from "@/lib/limits";
import { hasBought, refreshRating } from "@/lib/catalog";

const schema = z.object({
  productId: z.string().min(1).max(64),
  rating: z.coerce.number().int().min(1, "Pick a star rating").max(5),
  title: z.string().trim().max(100).optional(),
  body: z.string().trim().min(10, "Tell us a little more (at least 10 characters)").max(2000),
});

export type ReviewState = { ok?: boolean; error?: string };

export async function submitReview(_: ReviewState, form: FormData): Promise<ReviewState> {
  const user = await getUser();
  if (!user) return { error: "Please log in to write a review." };

  const parsed = schema.safeParse({
    productId: form.get("productId"),
    rating: form.get("rating"),
    title: form.get("title") || undefined,
    body: form.get("body"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { productId, rating, title, body } = parsed.data;

  const product = await db.product.findUnique({ where: { id: productId } });
  if (!product) return { error: "Product not found" };

  // Only customers who bought this product may review it (keeps reviews credible, blocks spam).
  if (!(await hasBought(user.id, productId)))
    return { error: "Only customers who have bought this product can review it." };

  const reviews = await hitLimit("review", user.id); // D-069
  if (!reviews.ok) return { error: `You've posted a lot of reviews today. ${tryAgainIn(reviews)}` };

  let photos: string[] = [];
  const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length) {
    // Photos cost storage and need moderating: at most 5 reviews with photos (up to 25 photos) per customer a day (D-067).
    const limit = await hitLimit("reviewPhotos", user.id);
    if (!limit.ok) return { error: `You've added a lot of photos today. ${tryAgainIn(limit)} Or post without photos.` };
    try {
      photos = await saveImages(files, 5);
    } catch (e) {
      return { error: uploadErrorMessage(e) };
    }
  }

  const existing = await db.review.findUnique({ where: { productId_userId: { productId, userId: user.id } } });
  if (existing) {
    await db.review.update({
      where: { id: existing.id },
      data: {
        rating,
        title,
        body,
        verified: true,
        createdAt: new Date(),
        ...(photos.length ? { photos: { deleteMany: {}, create: photos.map((url) => ({ url })) } } : {}),
      },
    });
  } else {
    await db.review.create({
      data: { productId, userId: user.id, rating, title, body, verified: true, photos: { create: photos.map((url) => ({ url })) } },
    });
  }
  await refreshRating(productId);
  revalidatePath(`/products/${product.slug}`);
  revalidatePath("/community");
  return { ok: true };
}
