"use client";

import { ArrowUpDown } from "lucide-react";
import { useFilters } from "./useFilters";

export const SORT_OPTIONS = [
  ["relevance", "Featured"],
  ["price-asc", "Price: Low to High"],
  ["price-desc", "Price: High to Low"],
  ["rating", "Avg. Customer Review"],
  ["newest", "Newest Arrivals"],
] as const;

export function SortSelect({ className = "" }: { className?: string }) {
  const { sp, update } = useFilters();
  return (
    <label className={`relative inline-flex items-center ${className}`}>
      <ArrowUpDown className="size-4 absolute left-3 pointer-events-none" />
      <select
        value={sp.get("sort") ?? "relevance"}
        onChange={(e) => update({ sort: e.target.value === "relevance" ? null : e.target.value })}
        className="appearance-none h-10 rounded-full border border-line bg-white pl-9 pr-4 text-sm font-medium outline-none focus:border-ink w-full"
        aria-label="Sort by"
      >
        {SORT_OPTIONS.map(([v, l]) => (
          <option key={v} value={v}>
            Sort: {l}
          </option>
        ))}
      </select>
    </label>
  );
}
