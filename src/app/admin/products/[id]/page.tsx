import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCategories } from "@/lib/catalog";
import { attributeSuggestions } from "@/lib/admin-data";
import { ProductForm } from "@/components/admin/ProductForm";

export const metadata = { title: "Edit product" };

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [product, categories, suggestions] = await Promise.all([
    db.product.findUnique({ where: { id }, include: { images: { orderBy: { sortOrder: "asc" } } } }),
    getCategories(),
    attributeSuggestions(),
  ]);
  if (!product) notFound();
  return (
    <div className="max-w-3xl">
      <div className="flex items-center justify-between mb-5 gap-3">
        <h1 className="font-display text-2xl md:text-3xl font-semibold">Edit product</h1>
        {product.active && <Link href={`/products/${product.slug}`} className="text-sm text-brand">View in store →</Link>}
      </div>
      <ProductForm product={product} categories={categories} suggestions={suggestions} />
    </div>
  );
}
