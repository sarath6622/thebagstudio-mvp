"use client";

import { useTransition } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { updateCartQty } from "@/actions/cart";

export function CartQty({ productId, quantity, max }: { productId: string; quantity: number; max: number }) {
  const [pending, start] = useTransition();
  const set = (q: number) => start(() => updateCartQty(productId, q));
  return (
    <div className={`inline-flex items-center rounded-full border border-line bg-white ${pending ? "opacity-50" : ""}`}>
      <button className="p-2" onClick={() => set(quantity - 1)} disabled={pending} aria-label={quantity === 1 ? "Remove" : "Decrease"}>
        {quantity === 1 ? <Trash2 className="size-4" /> : <Minus className="size-4" />}
      </button>
      <span className="w-7 text-center text-sm font-semibold tabular-nums">{quantity}</span>
      <button className="p-2 disabled:opacity-30" onClick={() => set(quantity + 1)} disabled={pending || quantity >= max} aria-label="Increase">
        <Plus className="size-4" />
      </button>
    </div>
  );
}
