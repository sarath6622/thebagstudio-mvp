import Link from "next/link";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { ORDER_STATUS_LABEL } from "@/lib/utils";
import { OrderStatusSelect } from "@/components/admin/OrderStatusSelect";

export const metadata = { title: "Orders" };

export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const orders = await db.order.findMany({
    where: status ? { status } : {},
    include: { user: true, items: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl md:text-3xl font-semibold">Orders</h1>
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        <Link href="/admin/orders" className={`chip ${!status ? "bg-ink text-cream border-ink" : ""}`}>All</Link>
        {Object.entries(ORDER_STATUS_LABEL).map(([k, v]) => (
          <Link key={k} href={`/admin/orders?status=${k}`} className={`chip ${status === k ? "bg-ink text-cream border-ink" : ""}`}>{v}</Link>
        ))}
      </div>
      <ul className="space-y-3">
        {orders.length === 0 && <li className="card p-6 text-center text-sm text-muted">No orders.</li>}
        {orders.map((o) => (
          <li key={o.id} className="card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{o.number} <span className="font-normal text-muted text-sm">· {formatINR(o.total)}</span></p>
                <p className="text-xs text-muted">
                  {o.createdAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · {o.paymentMethod ?? "—"}
                </p>
              </div>
              <OrderStatusSelect orderId={o.id} status={o.status} />
            </div>
            <div className="mt-3 grid sm:grid-cols-2 gap-3 text-sm">
              <ul className="space-y-1">
                {o.items.map((i) => (
                  <li key={i.id} className="flex gap-2"><span className="text-muted">{i.quantity}×</span><span className="truncate">{i.name}</span></li>
                ))}
              </ul>
              <p className="text-muted text-xs sm:text-sm">
                <span className="text-ink font-medium">{o.shipName}</span> · {o.shipPhone}
                <br />
                {o.shipLine1}{o.shipLine2 ? `, ${o.shipLine2}` : ""}, {o.shipCity}, {o.shipState} {o.shipPincode}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
