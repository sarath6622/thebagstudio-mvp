/** Pure helpers for audit entries (D-061); unit-tested. */

type Rec = Record<string, unknown>;

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Only the fields that changed: `{ before: {price: 1099}, after: {price: 999} }`, or null if nothing did. */
export function changes(before: Rec, after: Rec, keys: string[] = Object.keys(after)) {
  const b: Rec = {};
  const a: Rec = {};
  for (const k of keys) {
    if (!same(before[k], after[k])) {
      b[k] = before[k] ?? null;
      a[k] = after[k] ?? null;
    }
  }
  return Object.keys(a).length ? { before: b, after: a } : null;
}

const LABELS: Record<string, string> = {
  name: "name", description: "description", brand: "brand", categoryId: "category", price: "price", mrp: "MRP", stock: "stock",
  color: "colour", material: "material", capacity: "capacity", featured: "featured", active: "shown in store", slug: "web address",
  parentId: "parent category", sortOrder: "order", image: "image", courier: "courier", trackingNumber: "tracking number",
  adminNote: "admin note", hidden: "hidden",
};

const PAISE = new Set(["price", "mrp"]);
const rupees = (p: unknown) =>
  typeof p === "number" ? `₹${(p / 100).toLocaleString("en-IN", { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}` : String(p);

function show(k: string, v: unknown) {
  if (v == null || v === "") return "—";
  if (PAISE.has(k)) return rupees(v);
  if (typeof v === "boolean") return v ? "yes" : "no";
  const s = String(v);
  return s.length > 40 ? `${s.slice(0, 37)}…` : s;
}

/** "price ₹1,099 → ₹999, stock 4 → 10" (long text fields just say they changed). */
export function describeChanges(diff: { before: Rec; after: Rec } | null): string {
  if (!diff) return "no changes";
  return Object.keys(diff.after)
    .map((k) => {
      const label = LABELS[k] ?? k;
      if (k === "description" || k === "adminNote" || k === "image") return `${label} changed`;
      return `${label} ${show(k, diff.before[k])} → ${show(k, diff.after[k])}`;
    })
    .join(", ");
}
