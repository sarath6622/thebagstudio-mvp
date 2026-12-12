import Link from "next/link";
import { ROLE_LABEL, isAdminRole } from "@/lib/roles";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin, MessageCircle, Phone, ShoppingCart, Star } from "lucide-react";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { REVENUE_STATUSES, cn } from "@/lib/utils";
import { StatusBadge } from "@/components/StatusBadge";
import { Pill } from "@/components/admin/table/ui";
import { requireAdmin } from "@/lib/auth";
import { phoneLabel } from "@/lib/phone";

export const metadata = { title: "Customer" };

const day = (d: Date) => d.toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
const PAY_LABEL: Record<string, string> = { UPI: "UPI", CARD: "Card", NETBANKING: "Net banking", COD: "Cash on delivery" };

function ago(d: Date) {
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days < 1) return "today";
  if (days === 1) return "yesterday";
  if (days < 60) return `${days} days ago`;
  const months = Math.round(days / 30);
  return months < 12 ? `${months} months ago` : `${Math.round(days / 365)} yr ago`;
}

/**
 * Customer page, laid out for desktop (D-029): a sticky bar with contact buttons, their numbers,
 * a full order table on the left, and what they buy, where they live, their cart and reviews on the right.
 */
export default async function AdminCustomer({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin(); // layouts don't re-run on client navigation: every admin page checks for itself
  const { id } = await params;
  const user = await db.user.findUnique({
    where: { id },
    include: {
      orders: { orderBy: { createdAt: "desc" }, include: { items: { select: { productId: true, quantity: true, name: true, price: true, image: true } } } },
      addresses: true,
      reviews: { orderBy: { createdAt: "desc" }, include: { product: { select: { name: true, slug: true } } } },
      cart: { include: { product: { select: { id: true, name: true, price: true, stock: true } } } },
    },
  });
  if (!user) notFound();

  const paid = user.orders.filter((o) => REVENUE_STATUSES.includes(o.status));
  const spent = paid.reduce((s, o) => s + o.total, 0);
  const cancelled = user.orders.filter((o) => o.status === "CANCELLED").length;
  const phone10 = user.phone.replace(/\D/g, "").slice(-10);
  const initials = (user.name ?? "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const last = user.orders[0];
  const first = user.orders.at(-1);

  // What they buy: products by units across paid orders.
  const byProduct = new Map<string, { id: string; name: string; image: string | null; qty: number; total: number }>();
  for (const o of paid)
    for (const i of o.items) {
      const p = byProduct.get(i.productId) ?? { id: i.productId, name: i.name, image: i.image, qty: 0, total: 0 };
      p.qty += i.quantity;
      p.total += i.price * i.quantity;
      byProduct.set(i.productId, p);
    }
  const topProducts = [...byProduct.values()].sort((a, b) => b.total - a.total).slice(0, 5);

  // Preferred payment method.
  const payCount = new Map<string, number>();
  for (const o of paid) if (o.paymentMethod) payCount.set(o.paymentMethod, (payCount.get(o.paymentMethod) ?? 0) + 1);
  const favPay = [...payCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

  // Average days between orders (repeat buyers only).
  const gap = paid.length > 1 ? Math.round((paid[0].createdAt.getTime() - paid.at(-1)!.createdAt.getTime()) / 86_400_000 / (paid.length - 1)) : null;

  const segment = paid.length >= 2 ? { label: "Repeat buyer", tone: "gold" as const } : paid.length === 1 ? { label: "Buyer", tone: "navy" as const } : { label: "No orders yet", tone: "neutral" as const };
  // Spend per month over the last 12 months (IST), for the chart.
  const ym = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);
  const now = new Date();
  const months = Array.from({ length: 12 }, (_, k) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + k, 15));
    return { key: ym(d), label: d.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" }), total: 0, orders: 0 };
  });
  for (const o of paid) {
    const m = months.find((x) => x.key === ym(o.createdAt));
    if (m) { m.total += o.total; m.orders += 1; }
  }
  const cartTotal = user.cart.reduce((s, c) => s + c.product.price * c.quantity, 0);

  const stats = [
    { label: "Total spent", value: formatINR(spent), sub: `${paid.length} paid ${paid.length === 1 ? "order" : "orders"}` },
    { label: "Average order", value: paid.length ? formatINR(Math.round(spent / paid.length / 100) * 100) : "—", sub: favPay ? `Usually pays by ${PAY_LABEL[favPay] ?? favPay}` : "—" },
    { label: "Last order", value: last ? day(last.createdAt) : "—", sub: last ? ago(last.createdAt) : "Never ordered" },
    { label: "Orders placed", value: user.orders.length, sub: cancelled ? `${cancelled} cancelled` : gap ? `Every ~${gap} days` : "None cancelled" },
  ];

  return (
    <div>
      {/* Sticky header */}
      <div className="sticky top-14 md:top-0 z-30 -mx-4 md:-mx-8 -mt-5 md:-mt-8 mb-5 px-4 md:px-8 py-3 bg-cream/95 backdrop-blur border-b border-line">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link href="/admin/customers" aria-label="Back to customers" className="grid place-items-center size-9 rounded-lg border border-line bg-white hover:border-navy">
            <ArrowLeft className="size-4" />
          </Link>
          <span className="grid place-items-center size-10 rounded-full bg-navy text-gold-light text-sm font-semibold shrink-0">{initials}</span>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-xl font-bold leading-tight truncate">{user.name ?? "No name yet"}</h1>
              <Pill tone={segment.tone}>{segment.label}</Pill>
              {isAdminRole(user.role) && <Pill tone="navy">{ROLE_LABEL[user.role]}</Pill>}
            </div>
            <p className="text-xs text-muted">{phoneLabel(user.phone)} · customer since {day(user.createdAt)}</p>
          </div>
          <div className="flex gap-2 ml-auto">
            <a href={`tel:+91${phone10}`} className="btn-outline h-10 px-3 text-sm"><Phone className="size-4" /> Call</a>
            <a href={`https://wa.me/91${phone10}`} target="_blank" rel="noopener" className="btn-outline h-10 px-3 text-sm"><MessageCircle className="size-4" /> WhatsApp</a>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 mb-4">
        {stats.map((s) => (
          <div key={s.label} className="card p-4">
            <p className="text-xs font-medium text-muted">{s.label}</p>
            <p className="text-2xl font-semibold mt-1.5 tabular-nums leading-none">{s.value}</p>
            <p className="text-xs text-muted mt-2">{s.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] 2xl:grid-cols-[minmax(0,1fr)_400px] gap-4 items-start">
        <div className="space-y-4 min-w-0">
        <SpendChart months={months} />

        {/* Orders */}
        <section className="card overflow-hidden min-w-0">
          <div className="flex items-center justify-between px-4 pt-4 pb-3">
            <h2 className="font-semibold">Orders</h2>
            <Link href={`/admin/orders?q=${phone10}`} className="text-sm text-brand hover:underline">Open in orders</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="admin-table w-full text-sm">
              <thead>
                <tr>
                  <th className="text-left">Order</th>
                  <th className="text-left hidden md:table-cell">Date</th>
                  <th className="text-left hidden sm:table-cell">Items</th>
                  <th className="text-left hidden xl:table-cell">Payment</th>
                  <th className="text-left">Status</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {user.orders.length === 0 && (
                  <tr><td colSpan={6} className="text-center text-muted py-10">No orders yet.</td></tr>
                )}
                {user.orders.map((o) => {
                  const n = o.items.reduce((s, i) => s + i.quantity, 0);
                  return (
                    <tr key={o.id}>
                      <td className="whitespace-nowrap">
                        <Link href={`/admin/orders/${o.id}`} className="font-semibold hover:text-brand">{o.number}</Link>
                        <p className="text-xs text-muted md:hidden">{day(o.createdAt)}</p>
                      </td>
                      <td className="whitespace-nowrap text-muted hidden md:table-cell">{day(o.createdAt)}</td>
                      <td className="w-full max-w-0 hidden sm:table-cell">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="flex -space-x-2 shrink-0">
                            {o.items.slice(0, 3).map((i, k) => (
                              <span key={k} className="size-8 rounded-md overflow-hidden bg-sand ring-2 ring-white">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                {i.image && <img src={i.image} alt="" className="size-full object-cover" />}
                              </span>
                            ))}
                          </div>
                          <span className="truncate text-muted" title={o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}>
                            {o.items[0]?.name}{o.items.length > 1 ? ` +${o.items.length - 1} more` : ""}{n > 1 && o.items.length === 1 ? ` ×${n}` : ""}
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap text-muted hidden xl:table-cell">{o.paymentMethod ? PAY_LABEL[o.paymentMethod] ?? o.paymentMethod : "—"}</td>
                      <td className="whitespace-nowrap"><StatusBadge status={o.status} /></td>
                      <td className={cn("text-right tabular-nums font-semibold whitespace-nowrap", o.status === "CANCELLED" && "text-muted line-through font-normal")}>{formatINR(o.total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
        </div>

        <aside className="space-y-4">
          {/* Contact & addresses */}
          <section className="card p-4 text-sm space-y-3">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted"><MapPin className="size-3.5" /> {user.addresses.length > 1 ? "Addresses" : "Address"}</h2>
            {user.addresses.length === 0 && <p className="text-muted">None saved.</p>}
            {user.addresses.map((a) => (
              <div key={a.id}>
                <p className="font-semibold">{a.name} <span className="font-normal text-muted">· +91 {a.phone}</span></p>
                <p className="text-muted leading-relaxed">
                  {a.line1}{a.line2 && <>, {a.line2}</>}<br />
                  {a.city}, {a.state} {a.pincode}
                </p>
              </div>
            ))}
            <dl className="grid grid-cols-2 gap-2 pt-1">
              <div className="rounded-lg bg-cream px-3 py-2">
                <dt className="text-[11px] text-muted">First order</dt>
                <dd className="font-medium">{first ? day(first.createdAt) : "—"}</dd>
              </div>
              <div className="rounded-lg bg-cream px-3 py-2">
                <dt className="text-[11px] text-muted">Reviews written</dt>
                <dd className="font-medium">{user.reviews.length}</dd>
              </div>
            </dl>
          </section>

          {/* What they buy */}
          <section className="card p-4">
            <h2 className="font-semibold mb-3">What they buy</h2>
            {topProducts.length === 0 && <p className="text-sm text-muted">Nothing bought yet.</p>}
            <ul className="space-y-2.5">
              {topProducts.map((p) => (
                <li key={p.id} className="flex items-center gap-3 text-sm">
                  <span className="size-9 shrink-0 rounded-md overflow-hidden bg-sand">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.image && <img src={p.image} alt="" className="size-full object-cover" />}
                  </span>
                  <Link href={`/admin/products/${p.id}`} className="flex-1 min-w-0 truncate hover:text-brand">{p.name}</Link>
                  <span className="text-xs text-muted tabular-nums">×{p.qty}</span>
                  <span className="font-medium tabular-nums w-20 text-right">{formatINR(p.total)}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Cart */}
          {user.cart.length > 0 && (
            <section className="card p-4 border-accent/60">
              <div className="flex items-center justify-between mb-3">
                <h2 className="flex items-center gap-2 font-semibold"><ShoppingCart className="size-4" /> In their cart now</h2>
                <span className="text-sm font-semibold tabular-nums">{formatINR(cartTotal)}</span>
              </div>
              <ul className="space-y-1.5 text-sm">
                {user.cart.map((c) => (
                  <li key={c.id} className="flex justify-between gap-3">
                    <Link href={`/admin/products/${c.product.id}`} className="truncate hover:text-brand">{c.quantity}× {c.product.name}</Link>
                    {c.product.stock < c.quantity && <span className="text-xs text-red-700 shrink-0">Out of stock</span>}
                  </li>
                ))}
              </ul>
              <a href={`https://wa.me/91${phone10}?text=${encodeURIComponent(`Hi ${user.name ?? ""}, this is The Bag Studio. You left a few things in your cart. Can we help you complete your order?`)}`} target="_blank" rel="noopener" className="btn-outline h-9 w-full mt-3 text-sm">
                <MessageCircle className="size-4" /> Remind on WhatsApp
              </a>
            </section>
          )}

          {/* Reviews */}
          <section className="card p-4">
            <h2 className="font-semibold mb-3">Reviews</h2>
            {user.reviews.length === 0 && <p className="text-sm text-muted">No reviews.</p>}
            <ul className="divide-y divide-line">
              {user.reviews.map((r) => (
                <li key={r.id} className="py-2.5 first:pt-0 last:pb-0 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex gap-px shrink-0" aria-label={`${r.rating} out of 5`}>
                      {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={cn("size-3.5", n <= r.rating ? "fill-star text-star" : "text-line")} />)}
                    </span>
                    <Link href={`/products/${r.product.slug}#reviews`} className="truncate font-medium hover:text-brand">{r.product.name}</Link>
                    {r.hidden && <Pill>Hidden</Pill>}
                  </div>
                  {(r.title || r.body) && <p className="text-muted mt-1 line-clamp-2">{r.title ? <span className="text-ink">{r.title}. </span> : null}{r.body}</p>}
                  <p className="text-xs text-muted mt-1">{day(r.createdAt)}</p>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}

type Month = { key: string; label: string; total: number; orders: number };

/** 12 monthly bars, one navy hue; hover shows the exact amount; a table sits behind "Show as table". */
function SpendChart({ months }: { months: Month[] }) {
  const max = Math.max(...months.map((m) => m.total), 1);
  const yearTotal = months.reduce((s, m) => s + m.total, 0);
  const active = months.filter((m) => m.orders).length;
  return (
    <section className="card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 mb-4">
        <h2 className="font-semibold">Spending, last 12 months</h2>
        <p className="text-xs text-muted">{formatINR(yearTotal)} · bought in {active} of 12 months</p>
      </div>
      <div className="flex items-end gap-1.5 h-32" role="img" aria-label="Monthly spend for the last 12 months">
        {months.map((m) => (
          <div key={m.key} className="group relative flex-1 h-full flex flex-col justify-end">
            {m.total > 0 && (
              <span className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-navy px-2 py-1 text-[11px] text-white hidden group-hover:block z-10">
                {m.label}: {formatINR(m.total)} · {m.orders} {m.orders === 1 ? "order" : "orders"}
              </span>
            )}
            <div
              className={cn("w-full rounded-t-[4px]", m.total ? "bg-navy group-hover:bg-navy-soft" : "bg-line")}
              style={{ height: m.total ? `${Math.max(6, (m.total / max) * 100)}%` : "2px" }}
            />
          </div>
        ))}
      </div>
      <div className="flex gap-1.5 mt-1.5">
        {months.map((m) => <span key={m.key} className="flex-1 text-center text-[11px] text-muted">{m.label}</span>)}
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-xs text-muted">Show as table</summary>
        <table className="w-full mt-2 text-xs">
          <tbody>
            {months.map((m) => (
              <tr key={m.key} className="border-b border-line last:border-0">
                <td className="py-1">{m.label} {m.key.slice(0, 4)}</td>
                <td className="py-1 text-right tabular-nums">{m.orders}</td>
                <td className="py-1 text-right tabular-nums">{formatINR(m.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
