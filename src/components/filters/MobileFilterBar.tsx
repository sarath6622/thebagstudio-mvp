"use client";

import { useEffect, useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { SortSelect } from "./SortSelect";

const FILTER_KEYS = ["category", "minPrice", "maxPrice", "rating", "color", "material", "capacity", "brand", "inStock"];

/** Sticky "Filters / Sort" bar + bottom sheet for small screens. */
export function MobileFilterBar({ total, children }: { total: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const sp = useSearchParams();
  const count = FILTER_KEYS.reduce((n, k) => n + (sp.get(k) ? (sp.get(k)!.split(",").length) : 0), 0);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <div className="md:hidden sticky top-0 z-30 -mx-4 px-4 py-2 mt-2 bg-cream/95 backdrop-blur flex gap-2">
        <button onClick={() => setOpen(true)} className="btn-outline h-10 flex-1">
          <SlidersHorizontal className="size-4" /> Filters
          {count > 0 && <span className="grid place-items-center size-5 rounded-full bg-ink text-cream text-[11px]">{count}</span>}
        </button>
        <SortSelect className="flex-1" />
      </div>

      {open && (
        <div className="md:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40 animate-in fade-in" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[88dvh] flex flex-col rounded-t-3xl bg-cream">
            <div className="flex items-center justify-between px-5 h-14 border-b border-line shrink-0">
              <h2 className="font-semibold text-base">Filters</h2>
              <button onClick={() => setOpen(false)} aria-label="Close filters" className="p-2 -mr-2">
                <X className="size-5" />
              </button>
            </div>
            <div className="overflow-y-auto px-5 pb-4">{children}</div>
            <div className="p-4 border-t border-line shrink-0" style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}>
              <button onClick={() => setOpen(false)} className="btn-primary w-full h-12">
                Show {total} {total === 1 ? "result" : "results"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
