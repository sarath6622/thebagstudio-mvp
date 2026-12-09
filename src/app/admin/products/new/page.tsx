import { getCategories } from "@/lib/catalog";
import { attributeSuggestions } from "@/lib/admin-data";
import { ProductForm } from "@/components/admin/ProductForm";

export const metadata = { title: "New product" };

export default async function NewProduct() {
  const [categories, suggestions] = await Promise.all([getCategories(), attributeSuggestions()]);
  return <ProductForm categories={categories} suggestions={suggestions} />;
}
