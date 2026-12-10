import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCategories } from "@/lib/catalog";
import { attributeSuggestions } from "@/lib/admin-data";
import { REVENUE_STATUSES } from "@/lib/utils";
import { ProductForm } from "@/components/admin/ProductForm";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "Edit product" };

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin(); // layouts don't re-run on client navigation: every admin page checks for itself
  const { id } = await params;
  const [product, categories, suggestions, items, hiddenReviews] = await Promise.all([
    db.product.findUnique({ where: { id }, include: { images: { orderBy: { sortOrder: "asc" } } } }),
    getCategories(),
    attributeSuggestions(),
    db.orderItem.findMany({
      where: { productId: id, order: { status: { in: REVENUE_STATUSES } } },
      select: { quantity: true, price: true, orderId: true, order: { select: { createdAt: true } } },
    }),
    db.review.count({ where: { productId: id, hidden: true } }),
  ]);
  if (!product) notFound();
  const last = items.reduce<Date | null>((d, i) => (!d || i.order.createdAt > d ? i.order.createdAt : d), null);
  const stats = {
    sold: items.reduce((n, i) => n + i.quantity, 0),
    revenue: items.reduce((n, i) => n + i.price * i.quantity, 0),
    orders: new Set(items.map((i) => i.orderId)).size,
    ratingAvg: product.ratingAvg,
    ratingCount: product.ratingCount,
    hiddenReviews,
    lastSold: last ? last.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : null,
  };
  return <ProductForm product={product} categories={categories} suggestions={suggestions} stats={stats} />;
}
