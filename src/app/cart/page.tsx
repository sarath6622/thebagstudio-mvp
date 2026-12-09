import type { Metadata } from "next";
import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { getCartLines } from "@/lib/cart";
import { getSession } from "@/lib/auth";
import { formatINR, shippingFor, FREE_SHIPPING_ABOVE } from "@/lib/money";
import { CartQty } from "@/components/CartQty";
import { CheckoutSteps } from "@/components/CheckoutSteps";

export const metadata: Metadata = { title: "Cart" };

export default async function CartPage() {
  const [lines, session] = await Promise.all([getCartLines(), getSession()]);
  if (!lines.length)
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <div className="mx-auto grid place-items-center size-16 rounded-full bg-sand">
          <ShoppingBag className="size-7 text-brand" />
        </div>
        <h1 className="font-display text-2xl font-bold mt-4">Your cart is empty</h1>
        <p className="text-muted text-sm mt-1">Find something you&apos;ll love carrying.</p>
        <Link href="/products" className="btn-primary mt-6">Start shopping</Link>
      </div>
    );

  const subtotal = lines.reduce((s, l) => s + l.product.price * l.quantity, 0);
  const shipping = shippingFor(subtotal);
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  const remaining = FREE_SHIPPING_ABOVE - subtotal;
  const checkoutHref = session ? "/checkout" : "/login?next=/checkout";

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:py-10">
      <CheckoutSteps step={1} />
      <h1 className="font-display text-2xl md:text-3xl font-bold mt-4">Shopping cart</h1>
      <div className="mt-6 md:grid md:grid-cols-[1fr_22rem] md:gap-8 md:items-start">
        <ul className="card divide-y divide-line">
          {lines.map(({ product: p, quantity }) => (
            <li key={p.id} className="flex gap-3 md:gap-4 p-3 md:p-4">
              <Link href={`/products/${p.slug}`} className="size-24 md:size-28 shrink-0 rounded-xl overflow-hidden bg-sand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.images[0] && <img src={p.images[0].url} alt="" className="size-full object-cover" />}
              </Link>
              <div className="flex-1 min-w-0">
                <Link href={`/products/${p.slug}`} className="text-sm md:text-base font-medium line-clamp-2 hover:text-brand">{p.name}</Link>
                <p className="text-xs text-muted mt-0.5">{[p.color, p.capacity].filter(Boolean).join(" · ")}</p>
                <p className={`text-xs mt-1 ${p.stock >= quantity ? "text-success" : "text-red-700"}`}>
                  {p.stock >= quantity ? "In stock" : p.stock === 0 ? "Out of stock" : `Only ${p.stock} available`}
                </p>
                <div className="mt-2 flex items-center justify-between">
                  <CartQty productId={p.id} quantity={quantity} max={Math.min(10, Math.max(p.stock, 1))} />
                  <span className="font-semibold">{formatINR(p.price * quantity)}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <aside className="card p-5 mt-4 md:mt-0 md:sticky md:top-32 space-y-3 text-sm">
          {remaining > 0 ? (
            <p className="rounded-xl bg-sand px-3 py-2 text-xs">
              Add <b>{formatINR(remaining)}</b> more for <b>free delivery</b>.
            </p>
          ) : (
            <p className="rounded-xl bg-success/10 text-success px-3 py-2 text-xs font-medium">Your order qualifies for free delivery.</p>
          )}
          <div className="flex justify-between"><span>Subtotal ({count} {count === 1 ? "item" : "items"})</span><span>{formatINR(subtotal)}</span></div>
          <div className="flex justify-between"><span>Delivery</span><span>{shipping ? formatINR(shipping) : "FREE"}</span></div>
          <div className="flex justify-between text-base font-semibold border-t border-line pt-3">
            <span>Total</span><span>{formatINR(subtotal + shipping)}</span>
          </div>
          <Link href={checkoutHref} className="btn-accent w-full h-12 hidden md:inline-flex">Proceed to checkout</Link>
        </aside>
      </div>
      <div
        className="md:hidden fixed inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-line shadow-[0_-4px_16px_rgba(14,35,64,.06)] px-4 py-2.5 flex items-center gap-3"
        style={{ bottom: "calc(4rem + env(safe-area-inset-bottom))" }}
      >
        <div>
          <p className="text-[11px] text-muted leading-none">Total</p>
          <p className="font-bold text-navy">{formatINR(subtotal + shipping)}</p>
        </div>
        <Link href={checkoutHref} className="btn-accent flex-1 h-12">Checkout ({count} {count === 1 ? "item" : "items"})</Link>
      </div>
      <div className="md:hidden h-16" />
    </div>
  );
}
