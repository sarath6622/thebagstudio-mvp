import { getCategories } from "@/lib/catalog";
import { attributeSuggestions } from "@/lib/admin-data";
import { ProductForm } from "@/components/admin/ProductForm";

export const metadata = { title: "New product" };

export default async function NewProduct() {
  const [categories, suggestions] = await Promise.all([getCategories(), attributeSuggestions()]);
  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-2xl md:text-3xl font-semibold mb-5">Add product</h1>
      <ProductForm categories={categories} suggestions={suggestions} />
    </div>
  );
}
