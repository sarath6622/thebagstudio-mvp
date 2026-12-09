"use client";

import { useState, useTransition } from "react";
import { updateStock } from "@/actions/admin";
import { cn } from "@/lib/utils";

/** Inline stock editor for the products list: type a number, press Enter or tap away to save. */
export function StockInput({ productId, stock, compact }: { productId: string; stock: number; compact?: boolean }) {
  const [value, setValue] = useState(String(stock));
  const [saved, setSaved] = useState(stock);
  const [pending, start] = useTransition();
  const [flash, setFlash] = useState(false);

  const save = () => {
    const n = Number(value);
    if (value === "" || n === saved) return setValue(String(saved));
    start(async () => {
      const res = await updateStock(productId, n);
      if (res.error) {
        alert(res.error);
        setValue(String(saved));
      } else {
        setSaved(n);
        setFlash(true);
        setTimeout(() => setFlash(false), 1200);
      }
    });
  };

  return (
    <label className="flex flex-col items-center gap-0.5">
      <span className="sr-only">Stock</span>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        value={value}
        disabled={pending}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === "Enter" && (e.currentTarget.blur(), e.preventDefault())}
        className={cn(
          compact ? "w-16 h-9 rounded-lg" : "w-16 h-10 rounded-lg",
          " border text-center text-[16px] tabular-nums outline-none focus:border-navy focus:ring-2 focus:ring-navy/15",
          flash ? "border-success bg-success/10" : saved === 0 ? "border-red-300 text-red-700" : saved <= 5 ? "border-accent" : "border-line",
        )}
      />
      {!compact ? <span className="text-[10px] text-muted">{flash ? "Saved" : "in stock"}</span> : flash ? <span className="sr-only" role="status">Saved</span> : null}
    </label>
  );
}
