import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, FileText, Star } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { StatusBadge } from "@/components/StatusBadge";
import { cancelOrder, retryOrder } from "@/actions/orders";
import { ORDER_HOLD_MINUTES } from "@/lib/stock";

export const metadata = { title: "Order details" };

const STEPS = ["PAID", "SHIPPED", "DELIVERED"];

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ placed?: string; retry?: string }> }) {
  const { id } = await params;
  const { placed, retry } = await searchParams;
  const user = await requireUser(`/orders/${id}`);
  const order = await db.order.findFirst({
    where: { id, userId: user.id },
    include: {
      items: { include: { product: true } },
      // Refunds the customer should know about (D-057). Failed ones show as still in progress: the shop retries them.
      invoices: { select: { id: true }, take: 1 }, // the tax invoice, once shipped (D-082)
      payments: { select: { provider: true, refunds: { select: { id: true, amount: true, status: true, processedAt: true, createdAt: true } } } },
    },
  });
  if (!order) notFound();
  const refunds = order.payments
    .flatMap((p) => p.refunds.map((r) => ({ ...r, cash: p.provider === "cod" || p.provider === "manual" })))
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const day = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  const stepIndex = STEPS.indexOf(order.status);
  const unpaid = ["PENDING_PAYMENT", "PAYMENT_FAILED"].includes(order.status);

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:py-10 space-y-4">
      {placed && order.status === "PAID" && (
        <div className="card p-5 flex gap-3 items-start border-success/40 bg-success/5">
          <CheckCircle2 className="size-6 text-success shrink-0" />
          <div>
            <p className="font-semibold">Order placed, thank you!</p>
            <p className="text-sm text-muted">We&apos;ll text you on {order.shipPhone} when it ships.</p>
          </div>
        </div>
      )}

      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Order {order.number}</h1>
          <p className="text-sm text-muted">
            Placed {order.createdAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}
          </p>
        </div>
        <StatusBadge status={order.status} />
      </div>

      {stepIndex >= 0 && (
        <ol className="card p-5 grid grid-cols-3 text-xs text-center">
          {["Confirmed", "Shipped", "Delivered"].map((label, i) => (
            <li key={label} className="relative">
              <span className={`mx-auto block size-3.5 rounded-full ${i <= stepIndex ? "bg-success" : "bg-line"}`} />
              {i < 2 && <span className={`absolute top-1.5 left-1/2 w-full h-0.5 ${i < stepIndex ? "bg-success" : "bg-line"}`} />}
              <span className={`block mt-2 ${i <= stepIndex ? "font-semibold" : "text-muted"}`}>{label}</span>
            </li>
          ))}
        </ol>
      )}

      {order.trackingNumber && ["SHIPPED", "DELIVERED"].includes(order.status) && (
        <div className="card p-4 text-sm">
          <p className="font-semibold">Tracking</p>
          <p className="text-muted mt-0.5">
            {order.courier ? `${order.courier} · ` : ""}<span className="text-ink font-medium select-all">{order.trackingNumber}</span>
          </p>
        </div>
      )}

      {unpaid && (
        <div className="card p-4 flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
          <div className="text-sm">
            <p>{order.status === "PAYMENT_FAILED" ? "Payment failed for this order." : "This order is awaiting payment."}</p>
            {order.reservedUntil && (
              <p className="text-muted mt-0.5">
                Your items are held until {order.reservedUntil.toLocaleTimeString("en-IN", { timeStyle: "short", timeZone: "Asia/Kolkata" })}.
              </p>
            )}
          </div>
          <div className="flex gap-2">
            <form action={cancelOrder.bind(null, order.id)}>
              <button className="btn-outline h-10">Cancel</button>
            </form>
            <Link href={`/pay/${order.id}`} className="btn-accent h-10">Complete payment</Link>
          </div>
        </div>
      )}

      {order.status === "EXPIRED" && (
        <div className="card p-4 flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
          <div className="text-sm">
            {retry === "soldout" ? (
              <p className="text-red-700">Sorry, some of these items sold out in the meantime. <Link href="/cart" className="underline font-medium">Check your cart</Link> to order what&apos;s left.</p>
            ) : (
              <p>This order wasn&apos;t paid within {ORDER_HOLD_MINUTES} minutes, so we put the items back on sale.</p>
            )}
          </div>
          {retry !== "soldout" && (
            <form action={retryOrder.bind(null, order.id)}>
              <button className="btn-accent h-10 w-full sm:w-auto">Try again</button>
            </form>
          )}
        </div>
      )}

      <ul className="card divide-y divide-line">
        {order.items.map((i) => (
          <li key={i.id} className="flex gap-3 p-4">
            <div className="size-16 shrink-0 rounded-xl overflow-hidden bg-sand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {i.image && <img src={i.image} alt="" className="size-full object-cover" />}
            </div>
            <div className="flex-1 min-w-0">
              <Link href={`/products/${i.product.slug}`} className="text-sm font-medium line-clamp-2 hover:text-brand">{i.name}</Link>
              <p className="text-xs text-muted mt-0.5">Qty {i.quantity} · {formatINR(i.price)}</p>
              {["PAID", "SHIPPED", "DELIVERED"].includes(order.status) && (
                <Link href={`/products/${i.product.slug}#reviews`} className="inline-flex items-center gap-1 text-xs text-brand font-medium mt-1.5">
                  <Star className="size-3.5" /> Write a review
                </Link>
              )}
            </div>
            <span className="text-sm font-semibold">{formatINR(i.price * i.quantity)}</span>
          </li>
        ))}
      </ul>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="card p-4 text-sm">
          <h2 className="font-semibold mb-2">Shipping to</h2>
          <p>{order.shipName}</p>
          <p className="text-muted">
            {order.shipLine1}
            {order.shipLine2 ? `, ${order.shipLine2}` : ""}
            <br />
            {order.shipCity}, {order.shipState} {order.shipPincode}
            <br />
            {order.shipPhone}
          </p>
        </div>
        <div className="card p-4 text-sm space-y-1.5">
          <h2 className="font-semibold mb-2">Payment</h2>
          <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(order.subtotal)}</span></div>
          <div className="flex justify-between"><span>Delivery</span><span>{order.shipping ? formatINR(order.shipping) : "FREE"}</span></div>
          <div className="flex justify-between font-semibold"><span>Total</span><span>{formatINR(order.total)}</span></div>
          {order.invoices.length > 0 && (
            <Link href={`/orders/${order.id}/invoice`} className="inline-flex items-center gap-1.5 text-sm font-medium text-navy pt-1">
              <FileText className="size-4" /> Tax invoice
            </Link>
          )}
          {order.paymentMethod && <p className="text-xs text-muted pt-1 break-all">Method: {order.paymentMethod}{order.paymentRef && order.paymentRef !== "COD" ? ` · Ref ${order.paymentRef}` : ""}</p>}
          {refunds.map((r) => (
            <div key={r.id} className="flex justify-between gap-3 pt-2 mt-1 border-t border-line">
              <span>
                {r.status === "processed" ? `Refunded${r.processedAt ? ` on ${day(r.processedAt)}` : ""}` : "Refund in progress"}
                <span className="block text-xs text-muted">
                  {r.cash
                    ? r.status === "processed" ? "Paid back to you by the shop." : "The shop will pay this back to you."
                    : r.status === "processed"
                      ? "Back to your original payment method. Banks can take 5–7 working days to show it."
                      : "Going back to your original payment method, usually within 5–7 working days."}
                </span>
              </span>
              <span className="font-medium tabular-nums whitespace-nowrap">{formatINR(r.amount)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
