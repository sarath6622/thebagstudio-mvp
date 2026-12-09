"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Minus, Plus } from "lucide-react";
import { addToCart } from "@/actions/cart";
import { formatINR } from "@/lib/money";

export function AddToCart({ productId, stock, price }: { productId: string; stock: number; price: number }) {
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const max = Math.min(10, stock);

  const add = (thenCheckout: boolean) =>
    start(async () => {
      setError("");
      const res = await addToCart(productId, qty);
      if (!res.ok) return setError(res.error ?? "Could not add to cart");
      if (thenCheckout) router.push("/checkout");
      else {
        setAdded(true);
        setTimeout(() => setAdded(false), 2500);
      }
    });

  if (stock < 1) return <button disabled className="btn-outline w-full mt-5 h-12">Out of stock</button>;


  const buttons = (
    <>
      <button onClick={() => add(false)} disabled={pending} className="btn-outline border-navy text-navy flex-1 h-12">
        {added ? <><Check className="size-4" /> Added</> : "Add to cart"}
      </button>
      <button onClick={() => add(true)} disabled={pending} className="btn-accent flex-1 h-12">
        Buy now
      </button>
    </>
  );

  return (
    <div className="mt-5">
      <div className="flex items-center gap-3">
        <span className="text-sm font-medium">Quantity</span>
        <div className="inline-flex items-center rounded-xl border border-line bg-white">
          <button className="stepper-btn" disabled={qty <= 1} onClick={() => setQty(qty - 1)} aria-label="Decrease">
            <Minus className="size-4" />
          </button>
          <span className="w-8 text-center font-semibold tabular-nums">{qty}</span>
          <button className="stepper-btn" disabled={qty >= max} onClick={() => setQty(qty + 1)} aria-label="Increase">
            <Plus className="size-4" />
          </button>
        </div>
      </div>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="hidden md:flex gap-3 mt-4">{buttons}</div>
      {/* Sticky purchase bar on mobile, above the bottom nav */}
      <div
        className="md:hidden fixed inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-line shadow-[0_-4px_16px_rgba(14,35,64,.06)] px-3 py-2.5 flex gap-2 items-center"
        style={{ bottom: "calc(4rem + env(safe-area-inset-bottom))" }}
      >
        <div className="pr-1">
          <p className="text-[11px] text-muted leading-none">Total</p>
          <p className="font-bold text-navy">{formatINR(price * qty)}</p>
        </div>
        {buttons}
      </div>
    </div>
  );
}
