"use client";

import { ArrowUpDown } from "lucide-react";
import { useFilters } from "./useFilters";
import { Select } from "@/components/ui/Select";

export const SORT_OPTIONS = [
  ["relevance", "Featured"],
  ["bestselling", "Bestselling"],
  ["price-asc", "Price: Low to High"],
  ["price-desc", "Price: High to Low"],
  ["rating", "Avg. Customer Review"],
  ["newest", "Newest Arrivals"],
] as const;

export function SortSelect({ className = "" }: { className?: string }) {
  const { sp, update } = useFilters();
  const searching = !!sp.get("q"); // a search is ordered by how well products match it (D-083)
  return (
    <Select
      className={className}
      pill
      prefix="Sort:"
      icon={<ArrowUpDown />}
      aria-label="Sort by"
      align="end"
      value={sp.get("sort") ?? "relevance"}
      onChange={(v) => update({ sort: v === "relevance" ? null : v })}
      options={SORT_OPTIONS.map(([value, label]) => ({ value, label: value === "relevance" && searching ? "Best match" : label }))}
    />
  );
}
