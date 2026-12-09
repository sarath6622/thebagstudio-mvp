import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCartLines } from "@/lib/cart";
import { db } from "@/lib/db";
import { formatINR, shippingFor } from "@/lib/money";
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

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 md:py-10">
      <CheckoutSteps step={2} />
      <h1 className="font-display text-2xl md:text-3xl font-bold mt-4">Delivery details</h1>
      <div className="mt-6 md:grid md:grid-cols-[1fr_20rem] md:gap-8 md:items-start">
        <CheckoutForm
          total={formatINR(subtotal + shipping)}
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
        <aside className="card p-5 mt-6 md:mt-0 md:sticky md:top-32 text-sm">
          <h2 className="font-semibold">Order summary</h2>
          <ul className="mt-3 space-y-3">
            {lines.map(({ product: p, quantity }) => (
              <li key={p.id} className="flex gap-3">
                <div className="relative size-14 shrink-0 rounded-lg overflow-hidden bg-sand">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.images[0] && <img src={p.images[0].url} alt="" className="size-full object-cover" />}
                  <span className="absolute -top-0 -right-0 grid place-items-center min-w-5 h-5 px-1 rounded-bl-lg bg-ink text-cream text-[10px] font-bold">{quantity}</span>
                </div>
                <span className="flex-1 line-clamp-2">{p.name}</span>
                <span className="font-medium">{formatINR(p.price * quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t border-line pt-3 space-y-1.5">
            <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(subtotal)}</span></div>
            <div className="flex justify-between"><span>Delivery</span><span>{shipping ? formatINR(shipping) : "FREE"}</span></div>
            <div className="flex justify-between font-semibold text-base pt-1.5"><span>Total</span><span>{formatINR(subtotal + shipping)}</span></div>
          </div>
        </aside>
      </div>
    </div>
  );
}
