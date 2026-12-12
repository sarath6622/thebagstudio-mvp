import Link from "next/link";
import { Download, TrendingDown, TrendingUp } from "lucide-react";
import { ExportLink } from "@/components/admin/StepUp";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { REVENUE_STATUSES, cn } from "@/lib/utils";
import { istDayStart, istYmd } from "@/lib/admin-data";
import { RevenueChart, type DayPoint } from "@/components/admin/RevenueChart";
import { PageHeader } from "@/components/admin/table/ui";
import { RankList } from "@/components/admin/charts";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "Sales reports" };

const PERIODS = { today: "Today", "7d": "7 days", "30d": "30 days", month: "This month", "90d": "90 days", "365d": "12 months" } as const;
type Period = keyof typeof PERIODS;
const DAY = 86_400_000;
const PAY_LABEL: Record<string, string> = { COD: "Cash on delivery", CARD: "Card", NETBANKING: "Net banking", UPI: "UPI" };

/** [start, end) of the period in IST, plus the equally long period before it (for % change). */
function range(period: Period) {
  const today = istDayStart(istYmd(new Date()));
  const end = new Date(today.getTime() + DAY);
  let start: Date;
  if (period === "today") start = today;
  else if (period === "month") start = istDayStart(istYmd(new Date()).slice(0, 8) + "01");
  else start = new Date(end.getTime() - parseInt(period) * DAY);
  const len = end.getTime() - start.getTime();
  return { start, end, prevStart: new Date(start.getTime() - len) };
}

export default async function Reports({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  await requireAdmin(); // layouts don't re-run on client navigation: every admin page checks for itself
  const { period: raw } = await searchParams;
  const period: Period = raw && raw in PERIODS ? (raw as Period) : "30d";
  const { start, end, prevStart } = range(period);

  const [orders, prev, newCustomers] = await Promise.all([
    db.order.findMany({
      where: { createdAt: { gte: start, lt: end } },
      select: {
        total: true, shipping: true, status: true, paymentMethod: true, shipCity: true, createdAt: true,
        items: { select: { productId: true, name: true, price: true, quantity: true, product: { select: { category: { select: { name: true } } } } } },
      },
    }),
    db.order.aggregate({ where: { createdAt: { gte: prevStart, lt: start }, status: { in: REVENUE_STATUSES } }, _sum: { total: true }, _count: true }),
    db.user.count({ where: { role: "CUSTOMER", createdAt: { gte: start, lt: end } } }),
  ]);

  const paid = orders.filter((o) => REVENUE_STATUSES.includes(o.status));
  const revenue = paid.reduce((s, o) => s + o.total, 0);
  const prevRevenue = prev._sum.total ?? 0;
  const itemsSold = paid.reduce((s, o) => s + o.items.reduce((n, i) => n + i.quantity, 0), 0);
  const cancelled = orders.filter((o) => o.status === "CANCELLED");
  const unpaid = orders.filter((o) => ["PENDING_PAYMENT", "PAYMENT_FAILED"].includes(o.status));
  const codDue = paid.filter((o) => o.paymentMethod === "COD" && o.status !== "DELIVERED").reduce((s, o) => s + o.total, 0);

  // Chart buckets: days up to ~3 months, months beyond that.
  const monthly = end.getTime() - start.getTime() > 92 * DAY;
  const buckets = new Map<string, DayPoint>();
  for (let t = start.getTime(); t < end.getTime(); t += DAY) {
    const ymd = istYmd(new Date(t));
    const key = monthly ? ymd.slice(0, 7) : ymd;
    if (!buckets.has(key)) {
      const d = new Date(t);
      buckets.set(key, {
        day: key,
        label: d.toLocaleDateString("en-IN", monthly ? { month: "short", year: "numeric", timeZone: "Asia/Kolkata" } : { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }),
        revenue: 0,
        orders: 0,
      });
    }
  }
  for (const o of paid) {
    const ymd = istYmd(o.createdAt);
    const b = buckets.get(monthly ? ymd.slice(0, 7) : ymd);
    if (b) { b.revenue += o.total; b.orders += 1; }
  }
  const series = [...buckets.values()];

  const group = <K extends string>(keyOf: (i: (typeof paid)[number]["items"][number], o: (typeof paid)[number]) => K) => {
    const m = new Map<K, { revenue: number; qty: number }>();
    for (const o of paid) for (const i of o.items) {
      const k = keyOf(i, o);
      const r = m.get(k) ?? { revenue: 0, qty: 0 };
      r.revenue += i.price * i.quantity; r.qty += i.quantity;
      m.set(k, r);
    }
    return [...m.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.revenue - a.revenue);
  };
  const names = new Map(paid.flatMap((o) => o.items.map((i) => [i.productId, i.name] as const)));
  const topProducts = group((i) => i.productId).slice(0, 8).map((r) => ({ ...r, label: names.get(r.key) ?? "" , href: `/admin/products/${r.key}` }));
  const byCategory = group((i) => i.product.category.name).map((r) => ({ ...r, label: r.key }));
  const byPayment = tally(paid, (o) => o.paymentMethod ?? "Other");
  const byCity = tally(paid, (o) => o.shipCity.trim()).slice(0, 6);
  // Shares: products + categories are of item sales (excl. delivery); payments + cities are of revenue (order totals).
  const itemSales = byCategory.reduce((s, r) => s + r.revenue, 0);

  // Only compare when the earlier period has enough data to mean something (not a handful of rupees).
  const change = prevRevenue && prevRevenue * 20 >= revenue ? Math.round(((revenue - prevRevenue) / prevRevenue) * 100) : null;
  const stats = [
    { label: "Revenue", value: formatINR(revenue), change },
    { label: "Paid orders", value: paid.length },
    { label: "Average order", value: paid.length ? formatINR(Math.round(revenue / paid.length / 100) * 100) : "—" },
    { label: "Items sold", value: itemsSold },
    { label: "New customers", value: newCustomers },
    { label: "Cancelled", value: `${cancelled.length}${cancelled.length ? ` · ${formatINR(cancelled.reduce((s, o) => s + o.total, 0))}` : ""}` },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sales reports"
        description="Paid, shipped and delivered orders, by the date they were placed"
        actions={
          <div className="inline-flex flex-wrap rounded-lg border border-line bg-white p-0.5" role="group" aria-label="Period">
            {(Object.keys(PERIODS) as Period[]).map((p) => (
              <Link key={p} href={`/admin/reports?period=${p}`} aria-current={p === period ? "true" : undefined} className={cn("h-9 px-3 grid place-items-center rounded-md text-sm font-medium", p === period ? "bg-navy text-white" : "text-muted hover:text-ink")}>
                {PERIODS[p]}
              </Link>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="card p-4">
            <p className="text-xs text-muted">{s.label}</p>
            <p className="text-xl md:text-2xl font-semibold mt-1 tabular-nums">{s.value}</p>
            {"change" in s && s.change !== null && s.change !== undefined && (
              <p className={cn("mt-1 inline-flex items-center gap-1 text-xs font-medium", s.change >= 0 ? "text-success" : "text-red-700")}>
                {s.change >= 0 ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
                {s.change >= 0 ? "+" : ""}{s.change}% vs previous {PERIODS[period].toLowerCase().replace("this ", "")}
              </p>
            )}
          </div>
        ))}
      </div>

      {(unpaid.length > 0 || codDue > 0) && (
        <p className="text-sm text-muted">
          {unpaid.length > 0 && <>{unpaid.length} unpaid or failed {unpaid.length === 1 ? "order" : "orders"} worth {formatINR(unpaid.reduce((s, o) => s + o.total, 0))} are not counted. </>}
          {codDue > 0 && <>{formatINR(codDue)} is cash on delivery still to be collected.</>}
        </p>
      )}

      <section className="card p-4 space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-semibold">Revenue by {monthly ? "month" : "day"}</h2>
          <span className="text-xs text-muted">Paid, shipped and delivered orders</span>
        </div>
        {revenue === 0 ? <p className="text-sm text-muted py-8 text-center">No sales in this period.</p> : <RevenueChart data={series} />}
        <details className="text-sm">
          <summary className="cursor-pointer text-brand text-xs font-medium">Show as table</summary>
          <table className="w-full mt-2 text-xs tabular-nums">
            <thead><tr className="text-muted text-left"><th className="py-1 font-medium">{monthly ? "Month" : "Day"}</th><th className="py-1 font-medium text-right">Orders</th><th className="py-1 font-medium text-right">Revenue</th></tr></thead>
            <tbody>
              {series.filter((d) => d.orders).map((d) => (
                <tr key={d.day} className="border-t border-line"><td className="py-1">{d.label}</td><td className="py-1 text-right">{d.orders}</td><td className="py-1 text-right">{formatINR(d.revenue)}</td></tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>

      <div className="grid lg:grid-cols-2 gap-4">
        <Breakdown title="Best-selling products" rows={topProducts} unit="sold" total={itemSales} />
        <Breakdown title="Sales by category" rows={byCategory} unit="sold" total={itemSales} />
        <Breakdown title="Payment methods" rows={byPayment.map((r) => ({ ...r, label: PAY_LABEL[r.key] ?? r.key }))} unit="orders" total={revenue} ranked={false} />
        <Breakdown title="Top cities" rows={byCity.map((r) => ({ ...r, label: r.key }))} unit="orders" total={revenue} />
      </div>

      <GstRegister rows={await gstMonths()} />
    </div>
  );
}

/**
 * GST register (D-082): tax invoices and credit notes issued per month (India time), net of credit notes, with a
 * CSV per month for the accountant. By the date issued (= shipped), not the date ordered like the rest of the page.
 */
async function gstMonths() {
  const since = istDayStart(`${istYmd(new Date(Date.now() - 365 * DAY)).slice(0, 7)}-01`);
  const docs = await db.invoice.findMany({ where: { issuedAt: { gte: since } }, select: { kind: true, issuedAt: true, taxable: true, cgst: true, sgst: true, igst: true, total: true } });
  const months = new Map<string, { invoices: number; credits: number; taxable: number; tax: number; total: number }>();
  for (const d of docs) {
    const k = istYmd(d.issuedAt).slice(0, 7);
    const m = months.get(k) ?? { invoices: 0, credits: 0, taxable: 0, tax: 0, total: 0 };
    const sign = d.kind === "credit_note" ? -1 : 1;
    if (sign > 0) m.invoices++;
    else m.credits++;
    m.taxable += sign * d.taxable;
    m.tax += sign * (d.cgst + d.sgst + d.igst);
    m.total += sign * d.total;
    months.set(k, m);
  }
  return [...months.entries()].sort((a, b) => b[0].localeCompare(a[0]));
}

function GstRegister({ rows }: { rows: Awaited<ReturnType<typeof gstMonths>> }) {
  const label = (ym: string) => istDayStart(`${ym}-01`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  return (
    <section className="card p-4">
      <h2 className="font-semibold">GST register</h2>
      <p className="text-xs text-muted mt-0.5">Tax invoices (issued when orders ship) less credit notes (refunds), by month. Download a month for your accountant.</p>
      {rows.length === 0 ? (
        <p className="text-sm text-muted mt-3">No tax invoices yet. The first is issued when an order is marked shipped.</p>
      ) : (
        <table className="w-full text-sm mt-3 tabular-nums">
          <thead>
            <tr className="text-left text-xs text-muted border-b border-line">
              <th className="py-2 font-medium">Month</th>
              <th className="py-2 font-medium text-right">Invoices</th>
              <th className="py-2 font-medium text-right">Credit notes</th>
              <th className="py-2 font-medium text-right">Taxable value</th>
              <th className="py-2 font-medium text-right">GST</th>
              <th className="py-2 font-medium text-right">Total</th>
              <th className="py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map(([ym, m]) => (
              <tr key={ym} className="border-b border-line last:border-0">
                <td className="py-2">{label(ym)}</td>
                <td className="py-2 text-right">{m.invoices}</td>
                <td className="py-2 text-right">{m.credits}</td>
                <td className="py-2 text-right">{formatINR(m.taxable)}</td>
                <td className="py-2 text-right">{formatINR(m.tax)}</td>
                <td className="py-2 text-right">{formatINR(m.total)}</td>
                <td className="py-2 text-right">
                  <ExportLink href={`/admin/reports/gst?month=${ym}`} className="inline-flex items-center gap-1 text-navy font-medium hover:underline">
                    <Download className="size-3.5" /> CSV
                  </ExportLink>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function tally<T extends { total: number }>(orders: T[], keyOf: (o: T) => string) {
  const m = new Map<string, { revenue: number; qty: number }>();
  for (const o of orders) {
    const k = keyOf(o) || "Unknown";
    const r = m.get(k) ?? { revenue: 0, qty: 0 };
    r.revenue += o.total; r.qty += 1;
    m.set(k, r);
  }
  return [...m.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.revenue - a.revenue);
}

/** Report panel: a RankList (rank, value, share of `total`; no bars, D-040). */
function Breakdown({ title, rows, unit, total, ranked = true }: { title: string; rows: { key: string; label: string; revenue: number; qty: number; href?: string }[]; unit: string; total: number; ranked?: boolean }) {
  return (
    <section className="card p-4 min-w-0">
      <h2 className="font-semibold mb-4">{title}</h2>
      <RankList
        ranked={ranked}
        total={total}
        empty="No sales in this period."
        rows={rows.map((r) => ({ key: r.key, label: r.label, href: r.href, value: r.revenue, sub: `${r.qty} ${unit === "orders" && r.qty === 1 ? "order" : unit}` }))}
      />
    </section>
  );
}
