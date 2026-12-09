"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useFilters } from "@/components/filters/useFilters";
import { cn } from "@/lib/utils";
import { Select, type SelectOption } from "@/components/ui/Select";
import { DateRangePicker } from "@/components/ui/DatePicker";

/** Search box that writes `?q=` to the URL (debounced). */
export function SearchFilter({ placeholder, param = "q" }: { placeholder: string; param?: string }) {
  const { sp, update } = useFilters();
  const current = sp.get(param) ?? "";
  const [value, setValue] = useState(current);
  useEffect(() => setValue(current), [current]);
  useEffect(() => {
    if (value === current) return;
    const t = setTimeout(() => update({ [param]: value.trim() || null }), 350);
    return () => clearTimeout(t);
  }, [value, current, param, update]);
  return (
    <div className="relative flex-1 min-w-[220px]">
      <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        className="w-full h-10 rounded-lg border border-line bg-white pl-9 pr-3 text-[16px] md:text-sm outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
      />
    </div>
  );
}

/** Dropdown filter bound to one URL param. The first option should be the "all" choice with value "". */
export function SelectFilter({ param, options, label }: { param: string; options: SelectOption[]; label: string }) {
  const { sp, update } = useFilters();
  const value = sp.get(param) ?? "";
  return <Select aria-label={label} value={value} onChange={(v) => update({ [param]: v || null })} options={options} active={!!value} searchPlaceholder={`Search ${label.toLowerCase()}…`} />;
}

/** Date range (custom calendar + presets); writes `from` / `to` (YYYY-MM-DD). Future dates are disabled. */
export function DateRangeFilter({ today }: { today: string }) {
  const { sp, update } = useFilters();
  return (
    <DateRangePicker
      today={today}
      max={today}
      value={{ from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined }}
      onChange={(r) => update({ from: r?.from ?? null, to: r?.to ?? null })}
    />
  );
}

/** "Clear filters" link shown when any of `params` is set. */
export function ClearFilters({ params }: { params: string[] }) {
  const { sp, update } = useFilters();
  if (!params.some((p) => sp.get(p))) return null;
  return (
    <button onClick={() => update(Object.fromEntries(params.map((p) => [p, null])))} className="inline-flex items-center gap-1 h-10 px-2 text-sm text-muted hover:text-ink">
      <X className="size-4" /> Clear
    </button>
  );
}

/** Underlined tabs with counts, bound to one URL param (e.g. order status). */
export function TabFilter({ param, tabs }: { param: string; tabs: { value: string; label: string; count?: number }[] }) {
  const { sp, update } = useFilters();
  const value = sp.get(param) ?? "";
  return (
    <div className="flex gap-1 overflow-x-auto no-scrollbar border-b border-line px-2" role="tablist">
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            role="tab"
            aria-selected={active}
            onClick={() => update({ [param]: t.value || null })}
            className={cn(
              "relative shrink-0 h-11 px-3 text-sm font-medium whitespace-nowrap transition",
              active ? "text-navy" : "text-muted hover:text-ink",
            )}
          >
            {t.label}
            {t.count !== undefined && (
              <span className={cn("ml-1.5 inline-grid place-items-center min-w-5 h-5 px-1.5 rounded-full text-[11px] tabular-nums", active ? "bg-navy text-white" : "bg-sand text-muted")}>
                {t.count}
              </span>
            )}
            {active && <span className="absolute inset-x-2 -bottom-px h-0.5 bg-navy rounded" />}
          </button>
        );
      })}
    </div>
  );
}

/** Clickable column header: toggles `?sort=<col>&dir=asc|desc`. */
export function SortTh({ col, children, align = "left", defaultDir = "desc" }: { col: string; children: React.ReactNode; align?: "left" | "right"; defaultDir?: "asc" | "desc" }) {
  const { sp, update } = useFilters();
  const active = sp.get("sort") === col;
  const dir = sp.get("dir") === "asc" ? "asc" : "desc";
  const Icon = !active ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th className={align === "right" ? "text-right" : "text-left"} aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : undefined}>
      <button
        onClick={() => update({ sort: col, dir: active ? (dir === "asc" ? "desc" : "asc") : defaultDir })}
        className={cn("inline-flex items-center gap-1 hover:text-ink", active && "text-ink", align === "right" && "flex-row-reverse")}
      >
        {children}
        <Icon className={cn("size-3.5", !active && "opacity-40")} />
      </button>
    </th>
  );
}

/** Footer: "Showing 1–25 of 140", rows-per-page select, prev/next. */
export function Pagination({ page, pageSize, total }: { page: number; pageSize: number; total: number }) {
  const { sp, update } = useFilters();
  const router = useRouter();
  const pathname = usePathname();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const go = (p: number) => {
    const next = new URLSearchParams(sp.toString());
    if (p > 1) next.set("page", String(p)); else next.delete("page");
    router.push(`${pathname}?${next}`);
  };
  const first = total ? (page - 1) * pageSize + 1 : 0;
  const last = Math.min(page * pageSize, total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-line text-sm text-muted">
      <p className="tabular-nums">{total ? `Showing ${first}–${last} of ${total}` : "No results"}</p>
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          Rows
          <Select size="sm" aria-label="Rows per page" align="end" value={String(pageSize)} onChange={(v) => update({ size: v === "25" ? null : v })} options={[25, 50, 100].map((n) => ({ value: String(n), label: String(n) }))} />
        </div>
        <div className="flex items-center gap-1">
          <button disabled={page <= 1} onClick={() => go(page - 1)} className="grid place-items-center size-8 rounded-lg border border-line bg-white disabled:opacity-40" aria-label="Previous page">
            <ChevronLeft className="size-4" />
          </button>
          <span className="px-2 tabular-nums">{page} / {pages}</span>
          <button disabled={page >= pages} onClick={() => go(page + 1)} className="grid place-items-center size-8 rounded-lg border border-line bg-white disabled:opacity-40" aria-label="Next page">
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/** Row of filters above a table. */
export function Toolbar({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2 p-3 border-b border-line bg-white">{children}</div>;
}
