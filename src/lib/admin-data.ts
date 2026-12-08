import "server-only";
import { db } from "./db";

/** Distinct attribute values for the product form's autocomplete. */
export async function attributeSuggestions() {
  const rows = await db.product.findMany({ select: { color: true, material: true, capacity: true } });
  const uniq = (k: "color" | "material" | "capacity") =>
    [...new Set(rows.map((r) => r[k]).filter(Boolean) as string[])].sort();
  return { colors: uniq("color"), materials: uniq("material"), capacities: uniq("capacity") };
}
