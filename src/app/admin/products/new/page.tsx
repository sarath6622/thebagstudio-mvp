import { getCategories } from "@/lib/catalog";
import { attributeSuggestions } from "@/lib/admin-data";
import { ProductForm } from "@/components/admin/ProductForm";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "New product" };

export default async function NewProduct() {
  await requireAdmin(); // layouts don't re-run on client navigation: every admin page checks for itself
  const [categories, suggestions] = await Promise.all([getCategories(), attributeSuggestions()]);
  return <ProductForm categories={categories} suggestions={suggestions} />;
}
