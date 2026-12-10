import type { Metadata } from "next";
import { randomUUID } from "crypto";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCartLines } from "@/lib/cart";
import { db } from "@/lib/db";
import { Truck } from "lucide-react";
import { FREE_SHIPPING_ABOVE, formatINR, shippingFor } from "@/lib/money";
import { CheckoutForm } from "@/components/CheckoutForm";
import { CheckoutSteps } from "@/components/CheckoutSteps";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const user = await requireUser("/checkout");
  const lines = await getCartLines();
  if (!lines.length) redirect("/cart");
  const address = await db.address.findFirst({ where: { userId: user.id } });
  const subtotal = lines.reduce((s, l) => s + l.product.price * l.quantity, 0);
  const shipping = shippingFor(subtotal);

  const total = subtotal + shipping;
  const toFree = FREE_SHIPPING_ABOVE - subtotal;
  const itemCount = lines.reduce((n, l) => n + l.quantity, 0);

  const summary = (
    <div className="text-sm">
      <ul className="space-y-3">
        {lines.map(({ product: p, quantity }) => (
          <li key={p.id} className="flex items-center gap-3">
            <div className="relative size-14 shrink-0">
              <div className="size-full rounded-lg overflow-hidden bg-sand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.images[0] && <img src={p.images[0].url} alt="" className="size-full object-cover" />}
              </div>
              <span className="absolute -top-1.5 -right-1.5 grid place-items-center min-w-5 h-5 px-1 rounded-full bg-navy text-white text-[10px] font-bold ring-2 ring-white">
                {quantity}
              </span>
            </div>
            <span className="flex-1 min-w-0 line-clamp-2">{p.name}</span>
            <span className="font-medium tabular-nums">{formatINR(p.price * quantity)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-4 border-t border-line pt-4 space-y-2">
        <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="tabular-nums">{formatINR(subtotal)}</dd></div>
        <div className="flex justify-between">
          <dt className="text-muted">Delivery</dt>
          <dd className={shipping ? "tabular-nums" : "font-medium text-success"}>{shipping ? formatINR(shipping) : "FREE"}</dd>
        </div>
      </dl>
      {shipping > 0 && toFree > 0 && (
        <p className="mt-3 flex items-center gap-2 rounded-lg bg-accent/10 px-3 py-2 text-xs text-gold-ink">
          <Truck className="size-4 shrink-0" /> Add {formatINR(toFree)} more for free delivery
        </p>
      )}
      <div className="mt-4 border-t border-line pt-4 flex items-baseline justify-between">
        <span className="font-semibold text-base">Total</span>
        <span className="font-bold text-xl tabular-nums">{formatINR(total)}</span>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:py-10">
      <div className="max-w-xl">
        <CheckoutSteps step={2} />
      </div>
      <h1 className="font-display text-2xl md:text-3xl font-bold mt-6">Delivery details</h1>
      <p className="text-sm text-muted mt-1">Where should we send your order?</p>
      <CheckoutForm
        checkoutKey={randomUUID()}
        total={formatINR(total)}
        itemCount={itemCount}
        summary={summary}
        defaults={{
          name: address?.name ?? user.name ?? "",
          phone: address?.phone ?? user.phone.replace("+91", ""),
          line1: address?.line1 ?? "",
          line2: address?.line2 ?? "",
          city: address?.city ?? "",
          state: address?.state ?? "",
          pincode: address?.pincode ?? "",
        }}
      />
    </div>
  );
}
