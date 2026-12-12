"use client";

import { X } from "lucide-react";
import { useFilters } from "./useFilters";

/** Removable chips for every applied filter (like Amazon's breadcrumb chips). */
export function ActiveFilters() {
  const { sp, update, toggle, getList } = useFilters();
  const chips: { label: string; remove: () => void }[] = [];

  if (sp.get("q")) chips.push({ label: `“${sp.get("q")}”`, remove: () => update({ q: null, exact: null }) });
  const min = sp.get("minPrice"), max = sp.get("maxPrice");
  if (min || max)
    chips.push({
      label: min && max ? `₹${min} – ₹${max}` : min ? `Over ₹${min}` : `Under ₹${max}`,
      remove: () => update({ minPrice: null, maxPrice: null }),
    });
  if (sp.get("rating")) chips.push({ label: `${sp.get("rating")}★ & up`, remove: () => update({ rating: null }) });
  for (const key of ["brand", "color", "material", "capacity"])
    for (const v of getList(key)) chips.push({ label: v, remove: () => toggle(key, v) });
  if (sp.get("inStock")) chips.push({ label: "In stock", remove: () => update({ inStock: null }) });

  if (!chips.length) return null;
  return (
    <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap">
      {chips.map((c) => (
        <button key={c.label} onClick={c.remove} className="chip hover:border-ink">
          {c.label} <X className="size-3" />
        </button>
      ))}
      <button
        onClick={() =>
          update({ q: null, exact: null, minPrice: null, maxPrice: null, rating: null, brand: null, color: null, material: null, capacity: null, inStock: null })
        }
        className="chip border-transparent bg-transparent text-brand"
      >
        Clear all
      </button>
    </div>
  );
}
