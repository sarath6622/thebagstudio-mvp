import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, PackageCheck, Plus, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { REVENUE_STATUSES, cn } from "@/lib/utils";
import { istDayStart, istYmd } from "@/lib/admin-data";
import { StatusBadge } from "@/components/StatusBadge";
import { StockInput } from "@/components/admin/StockInput";
import { RevenueChart, type DayPoint } from "@/components/admin/RevenueChart";
import { OrderFunnel, Panel, RankList } from "@/components/admin/charts";
import { PageHeader, Table } from "@/components/admin/table/ui";
import { requireAdmin } from "@/lib/auth";
import { otpSendsToday } from "@/lib/otp-limits";

const DAY = 86_400_000;
const RANGES = { "7d": 7, "30d": 30, "90d": 90 } as const;
type Range = keyof typeof RANGES;
const PAY: Record<string, string> = { UPI: "UPI", CARD: "Card", NETBANKING: "Net banking", COD: "Cash on delivery" };

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ range?: string; chart?: string }> }) {
  await requireAdmin(); // layouts don't re-run on client navigation: every admin page checks for itself
  const sp = await searchParams;
  const range: Range = sp.range && sp.range in RANGES ? (sp.range as Range) : "30d";
  const metric = sp.chart === "orders" ? "orders" : "revenue";
  const days = RANGES[range];
  const todayYmd = istYmd(new Date());
  const end = new Date(istDayStart(todayYmd).getTime() + DAY);
  const start = new Date(end.getTime() - days * DAY);
  const prevStart = new Date(start.getTime() - days * DAY);
  const fromYmd = istYmd(start);
  const ordersLink = (extra: string) => `/admin/orders?from=${fromYmd}&to=${todayYmd}${extra}`;
  const otp = await otpSendsToday();

  const [orders, prev, newCustomers, prevCustomers, toShip, unpaid, outOfStock, lowStock, recent, refundsToCheck, paymentIssues] = await Promise.all([
    db.order.findMany({
      where: { createdAt: { gte: start, lt: end } },
      select: { total: true, status: true, paymentMethod: true, createdAt: true, items: { select: { productId: true, name: true, price: true, quantity: true, product: { select: { category: { select: { name: true } } } } } } },
    }),
    db.order.aggregate({ where: { createdAt: { gte: prevStart, lt: start }, status: { in: REVENUE_STATUSES } }, _sum: { total: true }, _count: true }),
    db.user.count({ where: { role: "CUSTOMER", createdAt: { gte: start, lt: end } } }),
    db.user.count({ where: { role: "CUSTOMER", createdAt: { gte: prevStart, lt: start } } }),
    db.order.findMany({ where: { status: "PAID" }, select: { total: true } }),
    db.order.count({ where: { status: { in: ["PENDING_PAYMENT", "PAYMENT_FAILED"] } } }),
    db.product.count({ where: { active: true, stock: 0 } }),
    db.product.findMany({ where: { active: true, stock: { lte: 5 } }, orderBy: { stock: "asc" }, take: 6, include: { images: { take: 1, orderBy: { sortOrder: "asc" } } } }),
    db.order.findMany({ orderBy: { createdAt: "desc" }, take: 7 }),
    // Refunds needing the shop (D-057): failed, not sent, or cash to pay back by hand.
    db.refund.findMany({
      where: { OR: [{ status: "failed" }, { status: "pending", sentAt: null, providerRefundId: null }] },
      orderBy: { createdAt: "asc" },
      take: 20,
      select: { id: true, amount: true, status: true, payment: { select: { order: { select: { id: true, number: true } } } } },
    }),
    db.paymentIssue.count({ where: { status: "open" } }),
  ]);

  const paid = orders.filter((o) => REVENUE_STATUSES.includes(o.status));
  const revenue = paid.reduce((s, o) => s + o.total, 0);
  const prevRevenue = prev._sum.total ?? 0;
  const aov = paid.length ? Math.round(revenue / paid.length / 100) * 100 : 0;
  const prevAov = prev._count ? Math.round(prevRevenue / prev._count / 100) * 100 : 0;
  const by = (s: string[]) => orders.filter((o) => s.includes(o.status)).length;

  const series: DayPoint[] = [];
  for (let t = start.getTime(); t < end.getTime(); t += DAY) {
    const d = new Date(t);
    series.push({ day: istYmd(d), label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }), revenue: 0, orders: 0 });
  }
  const idx = new Map(series.map((p, i) => [p.day, i]));
  for (const o of paid) {
    const p = series[idx.get(istYmd(o.createdAt)) ?? -1];
    if (p) { p.revenue += o.total; p.orders += 1; }
  }

  const tally = (keyOf: (i: (typeof paid)[number]["items"][number]) => string) => {
    const m = new Map<string, { value: number; qty: number }>();
    for (const o of paid) for (const i of o.items) {
      const k = keyOf(i);
      const r = m.get(k) ?? { value: 0, qty: 0 };
      r.value += i.price * i.quantity; r.qty += i.quantity; m.set(k, r);
    }
    return [...m.entries()].sort((a, b) => b[1].value - a[1].value);
  };
  const names = new Map(paid.flatMap((o) => o.items.map((i) => [i.productId, i.name] as const)));
  // Product + category shares are of item sales (excl. delivery); payment shares are of order totals (= revenue).
  const itemSales = paid.reduce((s, o) => s + o.items.reduce((t, i) => t + i.price * i.quantity, 0), 0);
  const topProducts = tally((i) => i.productId).slice(0, 5).map(([k, v]) => ({ key: k, label: names.get(k) ?? "", value: v.value, sub: `${v.qty} sold`, href: `/admin/products/${k}` }));
  const byCategory = tally((i) => i.product.category.name).slice(0, 5).map(([k, v]) => ({ key: k, label: k, value: v.value, sub: `${v.qty} sold` }));
  const payMap = new Map<string, { value: number; n: number }>();
  for (const o of paid) { const k = o.paymentMethod ?? "Other"; const r = payMap.get(k) ?? { value: 0, n: 0 }; r.value += o.total; r.n++; payMap.set(k, r); }
  const payments = [...payMap.entries()].sort((a, b) => b[1].value - a[1].value).map(([k, v]) => ({ key: k, label: PAY[k] ?? k, value: v.value, sub: `${v.n} ${v.n === 1 ? "order" : "orders"}`, href: ordersLink(`&pay=${k}`) }));

  const kpis = [
    { label: "Revenue", value: formatINR(revenue), now: revenue, before: prevRevenue },
    { label: "Paid orders", value: paid.length, now: paid.length, before: prev._count },
    { label: "Average order", value: aov ? formatINR(aov) : "—", now: aov, before: prevAov },
    { label: "New customers", value: newCustomers, now: newCustomers, before: prevCustomers },
  ];
  const shipValue = toShip.reduce((s, o) => s + o.total, 0);
  const rangeHref = (r: Range) => `/admin?${new URLSearchParams({ ...(r !== "30d" ? { range: r } : {}), ...(metric === "orders" ? { chart: "orders" } : {}) })}`;
  const chartHref = (m: string) => `/admin?${new URLSearchParams({ ...(range !== "30d" ? { range } : {}), ...(m === "orders" ? { chart: "orders" } : {}) })}`;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`Last ${days} days compared with the ${days} days before`}
        actions={
          <>
            <div className="inline-flex rounded-lg border border-line bg-white p-0.5" role="group" aria-label="Period">
              {(Object.keys(RANGES) as Range[]).map((r) => (
                <Link key={r} href={rangeHref(r)} aria-current={r === range ? "true" : undefined} className={cn("h-9 px-3 grid place-items-center rounded-md text-sm font-medium", r === range ? "bg-navy text-white" : "text-muted hover:text-ink")}>
                  {RANGES[r]} days
                </Link>
              ))}
            </div>
            <Link href="/admin/products/new" className="btn-accent h-10 px-4 text-sm"><Plus className="size-4" /> Add product</Link>
          </>
        }
      />

      {otp.sent >= otp.cap && (
        <div role="alert" className="mb-4 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertTriangle className="size-4 shrink-0" />
          <span>
            <span className="font-semibold">Login codes are paused until midnight.</span> Today&apos;s limit of {otp.cap} text messages was reached, so new
            customers can&apos;t log in (admins still can). If this isn&apos;t a busy sale day, it may be bots running up the SMS bill. Raise the limit
            with OTP_DAILY_CAP if needed.
          </span>
        </div>
      )}

      {paymentIssues > 0 && (
        <Link href="/admin/payments" role="alert" className="mb-4 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm hover:border-red-400">
          <AlertTriangle className="size-4 text-red-800 shrink-0" />
          <span className="text-red-800">
            <span className="font-semibold">{paymentIssues} {paymentIssues === 1 ? "payment issue" : "payment issues"} to check.</span> The daily check found payments at Razorpay that don&apos;t match the store&apos;s records.
          </span>
          <ArrowRight className="size-4 text-red-800 ml-auto shrink-0" />
        </Link>
      )}

      {refundsToCheck.length > 0 && (
        <div role="alert" className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm">
          <p className="font-semibold text-red-800 flex items-center gap-2">
            <AlertTriangle className="size-4" /> {refundsToCheck.length} {refundsToCheck.length === 1 ? "refund needs" : "refunds need"} a look
          </p>
          <p className="text-red-800/80 mt-0.5">Failed, not sent yet, or cash to pay back. Open the order and use the Payment box.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {refundsToCheck.map((r) => (
              <Link key={r.id} href={`/admin/orders/${r.payment.order.id}`} className="rounded-lg bg-white border border-red-200 px-2.5 h-8 inline-flex items-center gap-1.5 font-medium hover:border-red-400">
                {r.payment.order.number} <span className="text-muted tabular-nums">{formatINR(r.amount)}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Needs attention */}
      <div className="grid sm:grid-cols-3 gap-3 mb-5">
        <AttentionCard href="/admin/orders?status=PAID" icon={PackageCheck} label="To pack & ship" value={toShip.length} sub={toShip.length ? `${formatINR(shipValue)} of orders waiting` : "All caught up"} tone={toShip.length ? "task" : "ok"} />
        <AttentionCard href="/admin/orders?status=PENDING_PAYMENT" icon={Wallet} label="Awaiting or failed payment" value={unpaid} sub={unpaid ? "Follow up or cancel" : "Nothing pending"} tone={unpaid ? "warn" : "ok"} />
        <AttentionCard href="/admin/products?view=out" icon={AlertTriangle} label="Out of stock" value={outOfStock} sub={outOfStock ? "Shoppers can't buy these" : "Everything in stock"} tone={outOfStock ? "bad" : "ok"} />
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        {kpis.map((k) => {
          // Skip the comparison when the earlier period is tiny; "+2000%" says nothing useful.
          const change = k.before && k.before * 20 >= k.now ? Math.round(((k.now - k.before) / k.before) * 100) : null;
          return (
            <div key={k.label} className="rounded-2xl border border-line bg-white p-4">
              <p className="text-xs font-medium text-muted">{k.label}</p>
              <p className="text-2xl font-semibold mt-1.5 tabular-nums leading-none">{k.value}</p>
              <p className={cn("mt-2.5 inline-flex items-center gap-1 rounded-full px-2 h-6 text-xs font-medium", change === null ? "text-muted bg-cream" : change >= 0 ? "text-success bg-success/10" : "text-red-700 bg-red-50")}>
                {change === null ? "No earlier data" : <>{change >= 0 ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}{change >= 0 ? "+" : ""}{change}% vs previous</>}
              </p>
            </div>
          );
        })}
      </div>

      <div className="grid xl:grid-cols-3 gap-4 mb-4">
        <Panel
          title={metric === "revenue" ? "Revenue per day" : "Paid orders per day"}
          className="xl:col-span-2"
          extra={
            <div className="inline-flex rounded-lg bg-cream p-0.5 text-xs font-medium" role="group" aria-label="Chart">
              {[["revenue", "Revenue"], ["orders", "Orders"]].map(([m, l]) => (
                <Link key={m} href={chartHref(m)} scroll={false} aria-current={m === metric ? "true" : undefined} className={cn("h-7 px-3 grid place-items-center rounded-md", m === metric ? "bg-white shadow-sm text-ink" : "text-muted")}>{l}</Link>
              ))}
            </div>
          }
        >
          {paid.length === 0 ? <p className="text-sm text-muted py-16 text-center">No paid orders in this period yet.</p> : <RevenueChart data={series} metric={metric} height="h-56" />}
        </Panel>
        <Panel title="Order pipeline" extra={<span className="text-xs text-muted">Orders placed in period</span>}>
          <OrderFunnel
            stages={[
              { label: "Placed", count: orders.length, href: ordersLink("") },
              { label: "Paid / confirmed", count: by(["PAID", "SHIPPED", "DELIVERED"]), href: ordersLink("&status=OPEN") },
              { label: "Shipped", count: by(["SHIPPED", "DELIVERED"]), href: ordersLink("&status=SHIPPED") },
              { label: "Delivered", count: by(["DELIVERED"]), href: ordersLink("&status=DELIVERED") },
            ]}
            dropped={[
              { label: "Awaiting payment", count: by(["PENDING_PAYMENT"]), href: ordersLink("&status=PENDING_PAYMENT"), dot: "bg-amber-500" },
              { label: "Payment failed", count: by(["PAYMENT_FAILED"]), href: ordersLink("&status=PAYMENT_FAILED"), dot: "bg-red-600" },
              { label: "Cancelled", count: by(["CANCELLED"]), href: ordersLink("&status=CANCELLED") },
            ]}
          />
        </Panel>
      </div>

      <div className="grid lg:grid-cols-3 gap-4 mb-4">
        <Panel title="Best sellers"><RankList rows={topProducts} total={itemSales} empty="No sales in this period." /></Panel>
        <Panel title="Sales by category"><RankList rows={byCategory} total={itemSales} empty="No sales in this period." /></Panel>
        <Panel title="Payment methods"><RankList rows={payments} total={revenue} ranked={false} empty="No payments in this period." /></Panel>
      </div>

      <div className="grid xl:grid-cols-3 gap-4">
        <Panel title="Recent orders" flush className="xl:col-span-2" extra={<Link href="/admin/orders" className="text-sm text-navy font-medium inline-flex items-center gap-1">All orders <ArrowRight className="size-3.5" /></Link>}>
          <div className="border-t border-line">
            <Table>
              <thead><tr><th className="text-left">Order</th><th className="text-left">Customer</th><th className="text-left">Date</th><th className="text-right">Total</th><th className="text-left">Status</th></tr></thead>
              <tbody>
                {recent.length === 0 && <tr><td colSpan={5} className="text-center text-muted !py-8">No orders yet.</td></tr>}
                {recent.map((o) => (
                  <tr key={o.id}>
                    <td><Link href={`/admin/orders/${o.id}`} className="font-semibold text-navy hover:underline">{o.number}</Link></td>
                    <td className="max-w-40 truncate">{o.shipName}</td>
                    <td className="whitespace-nowrap text-muted">{o.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}</td>
                    <td className="text-right tabular-nums font-medium">{formatINR(o.total)}</td>
                    <td><StatusBadge status={o.status} /></td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        </Panel>
        <Panel title="Low stock" extra={<Link href="/admin/products?view=low" className="text-sm text-navy font-medium inline-flex items-center gap-1">Manage <ArrowRight className="size-3.5" /></Link>}>
          <ul className="divide-y divide-line -my-2">
            {lowStock.length === 0 && <li className="py-6 text-center text-sm text-muted">All products are well stocked.</li>}
            {lowStock.map((p) => (
              <li key={p.id} className="py-2 flex items-center gap-3">
                <div className="size-9 rounded-lg overflow-hidden bg-sand shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.images[0] && <img src={p.images[0].url} alt="" className="size-full object-cover" />}
                </div>
                <Link href={`/admin/products/${p.id}`} className="flex-1 min-w-0 truncate text-sm hover:underline">{p.name}</Link>
                <StockInput key={`${p.id}-${p.stock}`} productId={p.id} stock={p.stock} compact />
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}

// Colour = meaning, only when there's something to do: task (work waiting, brand gold), warn (follow up, amber),
// bad (losing sales, red). Cards stay white; only the icon chip and a hairline border carry the tone.
const TONE = {
  task: { card: "border-accent/50", icon: "bg-accent/15 text-gold-ink" },
  warn: { card: "border-amber-300", icon: "bg-amber-50 text-amber-700" },
  bad: { card: "border-red-200", icon: "bg-red-50 text-red-700" },
  ok: { card: "border-line", icon: "bg-success/10 text-success" },
};

function AttentionCard({ href, icon, label, value, sub, tone }: { href: string; icon: typeof Wallet; label: string; value: number; sub: string; tone: keyof typeof TONE }) {
  const Icon = tone === "ok" ? CheckCircle2 : icon;
  return (
    <Link href={href} className={cn("rounded-2xl border bg-white p-4 flex items-center gap-4 transition hover:shadow-sm hover:border-navy/40", TONE[tone].card)}>
      <span className={cn("grid place-items-center size-11 rounded-xl shrink-0", TONE[tone].icon)}><Icon className="size-5" /></span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted">{label}</p>
        <p className="text-2xl font-semibold tabular-nums leading-tight">{value}</p>
        <p className="text-xs text-muted truncate">{sub}</p>
      </div>
      <ArrowRight className="size-4 text-muted ml-auto shrink-0" />
    </Link>
  );
}
