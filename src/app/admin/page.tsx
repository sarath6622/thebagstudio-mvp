import Link from "next/link";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { StatusBadge } from "@/components/StatusBadge";

export default async function AdminDashboard() {
  const paid = { status: { in: ["PAID", "SHIPPED", "DELIVERED"] } };
  const [revenue, orderCount, toShip, products, lowStock, customers, reviews, recent] = await Promise.all([
    db.order.aggregate({ where: paid, _sum: { total: true } }),
    db.order.count({ where: paid }),
    db.order.count({ where: { status: "PAID" } }),
    db.product.count({ where: { active: true } }),
    db.product.findMany({ where: { active: true, stock: { lte: 5 } }, orderBy: { stock: "asc" }, take: 6 }),
    db.user.count({ where: { role: "CUSTOMER" } }),
    db.review.count(),
    db.order.findMany({ orderBy: { createdAt: "desc" }, take: 6, include: { user: true } }),
  ]);
  const stats = [
    { label: "Revenue", value: formatINR(revenue._sum.total ?? 0) },
    { label: "Orders", value: orderCount },
    { label: "To ship", value: toShip, href: "/admin/orders?status=PAID" },
    { label: "Active products", value: products, href: "/admin/products" },
    { label: "Customers", value: customers },
    { label: "Reviews", value: reviews, href: "/admin/reviews" },
  ];
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl md:text-3xl font-semibold">Dashboard</h1>
        <Link href="/admin/products/new" className="btn-primary h-10">+ Add product</Link>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {stats.map((s) => {
          const body = (
            <>
              <p className="text-xs text-muted">{s.label}</p>
              <p className="text-2xl font-semibold mt-1 tabular-nums">{s.value}</p>
            </>
          );
          return s.href ? (
            <Link key={s.label} href={s.href} className="card p-4 hover:border-ink">{body}</Link>
          ) : (
            <div key={s.label} className="card p-4">{body}</div>
          );
        })}
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Recent orders</h2>
            <Link href="/admin/orders" className="text-sm text-brand">All orders</Link>
          </div>
          <ul className="mt-3 divide-y divide-line text-sm">
            {recent.length === 0 && <li className="py-3 text-muted">No orders yet.</li>}
            {recent.map((o) => (
              <li key={o.id} className="py-2.5 flex items-center gap-3">
                <span className="font-medium">{o.number}</span>
                <span className="text-muted truncate flex-1">{o.user.name ?? o.user.phone}</span>
                <span>{formatINR(o.total)}</span>
                <StatusBadge status={o.status} />
              </li>
            ))}
          </ul>
        </section>
        <section className="card p-4">
          <h2 className="font-semibold">Low stock</h2>
          <ul className="mt-3 divide-y divide-line text-sm">
            {lowStock.length === 0 && <li className="py-3 text-muted">All products are well stocked.</li>}
            {lowStock.map((p) => (
              <li key={p.id} className="py-2.5 flex items-center gap-3">
                <Link href={`/admin/products/${p.id}`} className="flex-1 truncate hover:text-brand">{p.name}</Link>
                <span className={p.stock === 0 ? "text-red-700 font-semibold" : "text-brand font-semibold"}>{p.stock} left</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
