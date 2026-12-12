import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, CreditCard, FileText, MapPin, MessageCircle, Phone, Printer, User, XCircle } from "lucide-react";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { REVENUE_STATUSES, cn } from "@/lib/utils";
import { StatusBadge } from "@/components/StatusBadge";
import { OrderStatusSelect } from "@/components/admin/OrderStatusSelect";
import { ShippingForm } from "@/components/admin/ShippingForm";
import { AdminNoteForm } from "@/components/admin/AdminNoteForm";
import { orderLedger, refundable } from "@/lib/ledger";
import { MANUAL_PROVIDERS } from "@/lib/refunds";
import { RefundForm, RefundRowAction } from "@/components/admin/RefundControls";
import { requireAdmin } from "@/lib/auth";
import { phoneLabel } from "@/lib/phone";

export const metadata = { title: "Order" };

const when = (d: Date) => d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const short = (d: Date) => d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

const PAY_LABEL: Record<string, string> = { UPI: "UPI", CARD: "Card", NETBANKING: "Net banking", COD: "Cash on delivery" };
const PAYMENT_KIND: Record<string, string> = { dummy: "Online (test gateway)", razorpay: "Online (Razorpay)", cod: "Cash on delivery", manual: "Confirmed by the shop" };
const PAYMENT_STATUS: Record<string, string> = { captured: "Received", pending: "To collect on delivery", voided: "Not collected (cancelled)" };
/** One refund row's state for the shop (D-057): what happened, whether it needs them, and what they can do. */
function refundState(r: { status: string; sentAt: Date | null; providerRefundId: string | null; processedAt: Date | null }, manual: boolean) {
  if (r.status === "processed") return { label: `Refunded${r.processedAt ? ` ${short(r.processedAt)}` : ""}`, tone: "text-muted", action: null };
  if (r.status === "failed") return { label: "Refund failed", tone: "text-red-700 font-medium", action: "retry" as const };
  if (manual) return { label: "To pay back by hand", tone: "text-amber-700 font-medium", action: "paidBack" as const };
  if (!r.sentAt && !r.providerRefundId) return { label: "Refund not sent", tone: "text-amber-700 font-medium", action: "send" as const };
  return { label: "Refund processing", tone: "text-amber-700", action: null };
}
const STEP_OF: Record<string, number> = { PENDING_PAYMENT: 0, PAYMENT_FAILED: 0, PAID: 1, SHIPPED: 2, DELIVERED: 3, CANCELLED: -1, EXPIRED: -1 };

/**
 * Order page, laid out for desktop (D-029): a sticky bar with every action, a progress tracker across the
 * full width, then the order itself on the left (items, shipping, note) and the people and money on the right.
 */
export default async function AdminOrder({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin(); // layouts don't re-run on client navigation: every admin page checks for itself
  const { id } = await params;
  const order = await db.order.findUnique({
    where: { id },
    include: {
      items: { include: { product: { select: { stock: true } } } },
      user: { include: { _count: { select: { orders: true } } } },
      events: { orderBy: { createdAt: "desc" } },
      invoices: { orderBy: { issuedAt: "asc" }, select: { id: true, kind: true, number: true, issuedAt: true, total: true } },
    },
  });
  if (!order) notFound();

  const [spent, ledger] = await Promise.all([
    db.order.aggregate({ where: { userId: order.userId, status: { in: REVENUE_STATUSES } }, _sum: { total: true }, _count: true }),
    orderLedger(order.id),
  ]);

  const qty = order.items.reduce((n, i) => n + i.quantity, 0);
  const shippable = ["PAID", "SHIPPED", "DELIVERED"].includes(order.status);
  const paid = REVENUE_STATUSES.includes(order.status);
  const cod = order.paymentMethod === "COD";
  const phone10 = order.shipPhone.replace(/\D/g, "").slice(-10);
  const waText = encodeURIComponent(`Hi ${order.shipName}, this is The Bag Studio about your order ${order.number}.`);

  // Progress tracker: when each stage happened, from the order history.
  const at = (s: string) => order.events.find((e) => e.status === s)?.createdAt;
  const step = STEP_OF[order.status] ?? 0;
  const steps = [
    { label: "Placed", date: order.createdAt },
    { label: cod ? "Confirmed (COD)" : "Paid", date: at("PAID") },
    { label: "Shipped", date: at("SHIPPED"), sub: order.courier ? `${order.courier}${order.trackingNumber ? ` · ${order.trackingNumber}` : ""}` : undefined },
    { label: "Delivered", date: at("DELIVERED") },
  ];

  return (
    <div>
      {/* Sticky action bar */}
      <div className="sticky top-14 md:top-0 z-30 -mx-4 md:-mx-8 -mt-5 md:-mt-8 mb-5 px-4 md:px-8 py-3 bg-cream/95 backdrop-blur border-b border-line">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link href="/admin/orders" aria-label="Back to orders" className="grid place-items-center size-9 rounded-lg border border-line bg-white hover:border-navy">
            <ArrowLeft className="size-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-xl font-bold leading-tight">{order.number}</h1>
              <StatusBadge status={order.status} />
            </div>
            <p className="text-xs text-muted">Placed {when(order.createdAt)} · {qty} {qty === 1 ? "item" : "items"} · {formatINR(order.total)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <label className="flex items-center gap-2 text-sm text-muted">
              Status <OrderStatusSelect orderId={order.id} status={order.status} />
            </label>
            <a href={`tel:+91${phone10}`} aria-label="Call customer" className="btn-outline h-10 px-3 text-sm"><Phone className="size-4" /> <span className="hidden sm:inline">Call</span></a>
            <a href={`https://wa.me/91${phone10}?text=${waText}`} target="_blank" rel="noopener" aria-label="Message customer on WhatsApp" className="btn-outline h-10 px-3 text-sm">
              <MessageCircle className="size-4" /> <span className="hidden sm:inline">WhatsApp</span>
            </a>
            <Link href={`/admin/orders/${order.id}/invoice`} target="_blank" aria-label={order.invoices.length ? "Open invoice" : "Open packing slip"} className="btn-outline h-10 px-3 text-sm">
              <Printer className="size-4" /> <span className="hidden sm:inline">{order.invoices.length ? "Invoice" : "Packing slip"}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Progress tracker */}
      <section className="card px-5 py-4 mb-4" aria-label="Order progress">
        {order.status === "CANCELLED" ? (
          <div className="flex items-center gap-3 text-sm">
            <XCircle className="size-5 text-red-700 shrink-0" />
            <p><span className="font-semibold">Cancelled</span>{at("CANCELLED") && <span className="text-muted"> on {when(at("CANCELLED")!)}</span>}. Placed {when(order.createdAt)}.</p>
          </div>
        ) : order.status === "EXPIRED" ? (
          <div className="flex items-center gap-3 text-sm">
            <XCircle className="size-5 text-muted shrink-0" />
            <p><span className="font-semibold">Expired</span>{at("EXPIRED") && <span className="text-muted"> on {when(at("EXPIRED")!)}</span>}: not paid in time, so its items went back on sale. Placed {when(order.createdAt)}.</p>
          </div>
        ) : (
          <ol className="grid grid-cols-4 gap-2">
            {steps.map((s, i) => {
              const done = i <= step && (i === 0 || order.status !== "PAYMENT_FAILED");
              return (
                <li key={s.label} className="relative min-w-0">
                  {i < steps.length - 1 && <span className={cn("hidden sm:block absolute top-3.5 left-10 right-3 h-0.5 rounded-full", i < step ? "bg-navy" : "bg-line")} aria-hidden />}
                  <div className="relative flex flex-col items-start gap-1.5">
                    <span className={cn("grid place-items-center size-7 rounded-full border-2 text-xs font-semibold", done ? "bg-navy border-navy text-white" : "bg-white border-line text-muted")}>
                      {done ? <Check className="size-4" /> : i + 1}
                    </span>
                    <div className="min-w-0">
                      <p className={cn("text-xs sm:text-sm font-medium", !done && "text-muted")}>{s.label}</p>
                      <p className="hidden sm:block text-xs text-muted truncate">
                        {done && s.date ? short(s.date) : i === step + 1 ? (order.status === "PAYMENT_FAILED" && i === 1 ? "Payment failed" : "Next") : done ? "Done" : "—"}
                      </p>
                      {s.sub && <p className="hidden sm:block text-xs text-muted truncate" title={s.sub}>{s.sub}</p>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] 2xl:grid-cols-[minmax(0,1fr)_400px] gap-4 items-start">
        {/* Left: the order itself */}
        <div className="space-y-4 min-w-0">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between px-4 pt-4 pb-3">
              <h2 className="font-semibold">Items</h2>
              <span className="text-xs text-muted">{qty} {qty === 1 ? "item" : "items"}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="admin-table w-full text-sm">
                <thead>
                  <tr>
                    <th className="text-left">Product</th>
                    <th className="text-right hidden sm:table-cell">Price</th>
                    <th className="text-right">Qty</th>
                    <th className="text-right hidden sm:table-cell">In stock</th>
                    <th className="text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((i) => (
                    <tr key={i.id}>
                      <td>
                        <div className="flex items-center gap-3 sm:min-w-56">
                          <div className="size-11 shrink-0 rounded-lg overflow-hidden bg-sand">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {i.image && <img src={i.image} alt="" className="size-full object-cover" />}
                          </div>
                          <Link href={`/admin/products/${i.productId}`} className="font-medium line-clamp-2 hover:text-brand">{i.name}</Link>
                        </div>
                      </td>
                      <td className="text-right tabular-nums hidden sm:table-cell">{formatINR(i.price)}</td>
                      <td className="text-right tabular-nums">{i.quantity}</td>
                      <td className={cn("text-right tabular-nums hidden sm:table-cell", i.product.stock <= 5 && "text-red-700 font-medium")}>{i.product.stock}</td>
                      <td className="text-right tabular-nums font-semibold">{formatINR(i.price * i.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="border-t border-line bg-cream/50 px-4 py-3 text-sm grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 sm:ml-auto sm:w-80">
              <dt className="text-muted">Subtotal</dt><dd className="text-right tabular-nums">{formatINR(order.subtotal)}</dd>
              <dt className="text-muted">Delivery</dt><dd className="text-right tabular-nums">{order.shipping ? formatINR(order.shipping) : "Free"}</dd>
              <dt className="font-semibold text-base pt-1">Total</dt><dd className="text-right font-semibold text-base pt-1 tabular-nums">{formatINR(order.total)}</dd>
            </dl>
          </section>

          <div className={cn("grid gap-4 items-start", shippable && "xl:grid-cols-2")}>
            {shippable && (
              <section className="card p-4 space-y-3">
                <h2 className="font-semibold">Shipping</h2>
                <ShippingForm orderId={order.id} status={order.status} courier={order.courier} trackingNumber={order.trackingNumber} />
              </section>
            )}
            <section className="card p-4 space-y-3">
              <h2 className="font-semibold">Private note <span className="text-xs font-normal text-muted">· only admins see this</span></h2>
              <AdminNoteForm orderId={order.id} note={order.adminNote} />
            </section>
          </div>
        </div>

        {/* Right: people, money, history */}
        <aside className="space-y-4">
          <section className="card divide-y divide-line text-sm">
            <div className="p-4 space-y-1">
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted"><User className="size-3.5" /> Customer</h2>
              <Link href={`/admin/customers/${order.userId}`} className="block font-semibold hover:text-brand pt-1">{order.user.name ?? phoneLabel(order.user.phone)}</Link>
              <p className="text-muted">{phoneLabel(order.user.phone)}</p>
              <div className="grid grid-cols-2 gap-2 pt-2">
                <div className="rounded-lg bg-cream px-3 py-2">
                  <p className="text-[11px] text-muted">Orders</p>
                  <p className="font-semibold tabular-nums">{order.user._count.orders}</p>
                </div>
                <div className="rounded-lg bg-cream px-3 py-2">
                  <p className="text-[11px] text-muted">Total spent</p>
                  <p className="font-semibold tabular-nums">{formatINR(spent._sum.total ?? 0)}</p>
                </div>
              </div>
            </div>
            <div className="p-4 space-y-1">
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted"><MapPin className="size-3.5" /> Deliver to</h2>
              <p className="font-semibold pt-1">{order.shipName}</p>
              <p className="text-muted leading-relaxed">
                {order.shipLine1}{order.shipLine2 && <>, {order.shipLine2}</>}<br />
                {order.shipCity}, {order.shipState} {order.shipPincode}
              </p>
              <p className="text-muted">+91 {phone10}</p>
            </div>
            <div className="p-4 space-y-1">
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted"><CreditCard className="size-3.5" /> Payment</h2>
              <div className="flex items-center justify-between pt-1">
                <p className="font-semibold">{order.paymentMethod ? PAY_LABEL[order.paymentMethod] ?? order.paymentMethod : "Not paid"}</p>
                <span className={cn("text-xs font-semibold", paid && !cod ? "text-success" : cod && paid ? "text-gold-ink" : "text-muted")}>
                  {paid ? (cod ? `Collect ${formatINR(order.total)}` : "Paid") : order.status === "PAYMENT_FAILED" ? "Failed" : order.status === "CANCELLED" || order.status === "EXPIRED" ? "—" : "Waiting"}
                </span>
              </div>
              {order.paymentRef && order.paymentRef !== "COD" && <p className="text-xs text-muted font-mono break-all">{order.paymentRef}</p>}
              {/* Money ledger (D-052): every payment and refund on record for this order. */}
              {ledger.payments.length > 0 && (
                <ul className="pt-2 mt-2 border-t border-line space-y-2 text-xs" aria-label="Payments and refunds">
                  {ledger.payments.map((p) => (
                    <li key={p.id} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span>
                          {PAYMENT_KIND[p.provider] ?? p.provider}
                          {p.method && p.provider !== "cod" ? ` · ${PAY_LABEL[p.method] ?? p.method}` : ""}
                          <span className="text-muted"> · {short(p.createdAt)}</span>
                        </span>
                        <span className="tabular-nums font-medium whitespace-nowrap">{formatINR(p.amount)}</span>
                      </div>
                      <p className="text-muted">{PAYMENT_STATUS[p.status] ?? p.status}{p.note ? ` · ${p.note}` : ""}</p>
                      {p.refunds.map((r) => {
                        const s = refundState(r, MANUAL_PROVIDERS.includes(p.provider));
                        return (
                          <div key={r.id} className="pl-3 border-l-2 border-line space-y-0.5">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className={s.tone}>{s.label} · {r.reason}</span>
                              <span className="tabular-nums whitespace-nowrap">−{formatINR(r.amount)}</span>
                            </div>
                            {r.error && r.status !== "processed" && <p className="text-red-700">{r.error}</p>}
                            {r.providerRefundId && <p className="text-muted font-mono break-all">{r.providerRefundId}</p>}
                            {s.action && <RefundRowAction refundId={r.id} kind={s.action} />}
                          </div>
                        );
                      })}
                      {p.status === "captured" && refundable(p) > 0 && (
                        <RefundForm paymentId={p.id} max={refundable(p)} manual={MANUAL_PROVIDERS.includes(p.provider)} />
                      )}
                    </li>
                  ))}
                  {(ledger.refundPending > 0 || ledger.refunded > 0 || ledger.refundFailed > 0) && (
                    <li className="flex justify-between pt-1 border-t border-line font-medium">
                      <span>Kept after refunds</span>
                      <span className="tabular-nums">{formatINR(ledger.received - ledger.refunded - ledger.refundPending)}</span>
                    </li>
                  )}
                </ul>
              )}
            </div>
          </section>

          {/* GST documents (D-082): the tax invoice is issued when the order ships; a credit note per refund after that. */}
          {(order.invoices.length > 0 || shippable) && (
            <section className="card p-4 text-sm">
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted"><FileText className="size-3.5" /> Tax invoice</h2>
              {order.invoices.length === 0 ? (
                <p className="mt-2 text-muted">Issued automatically when you mark the order shipped.</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {order.invoices.map((d) => (
                    <li key={d.id} className="flex justify-between gap-3">
                      <span>
                        <Link href={`/admin/orders/${order.id}/invoice`} target="_blank" className="font-medium text-navy hover:underline tabular-nums">{d.number}</Link>
                        <span className="block text-xs text-muted">{d.kind === "credit_note" ? "Credit note" : "Tax invoice"} · {short(d.issuedAt)}</span>
                      </span>
                      <span className="tabular-nums">{d.kind === "credit_note" ? "−" : ""}{formatINR(d.total)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section className="card p-4">
            <h2 className="font-semibold">History</h2>
            <ol className="mt-3 text-sm">
              {order.events.length === 0 && <li className="text-muted">No history recorded for this order (placed before history was added).</li>}
              {order.events.map((e, i) => (
                <li key={e.id} className="relative flex gap-3 pb-3 last:pb-0">
                  {i < order.events.length - 1 && <span className="absolute left-[3px] top-3 bottom-0 w-px bg-line" aria-hidden />}
                  <span className={cn("relative mt-1.5 size-[7px] shrink-0 rounded-full", e.status ? "bg-navy" : "bg-muted/40")} />
                  <div className="min-w-0">
                    <p>{e.message}</p>
                    <p className="text-xs text-muted">{when(e.createdAt)} · {e.actor === "admin" ? "Shop" : e.actor === "customer" ? "Customer" : "Automatic"}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
