import type { Metadata } from "next";
import Link from "next/link";
import { Package } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { StatusBadge } from "@/components/StatusBadge";

export const metadata: Metadata = { title: "Your orders" };

export default async function OrdersPage() {
  const user = await requireUser("/orders");
  const orders = await db.order.findMany({
    where: { userId: user.id },
    include: { items: true },
    orderBy: { createdAt: "desc" },
  });
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:py-10">
      <h1 className="font-display text-2xl md:text-3xl font-bold">Your orders</h1>
      {orders.length === 0 ? (
        <div className="card p-10 mt-6 text-center">
          <Package className="size-8 mx-auto text-brand" />
          <p className="mt-3 font-medium">No orders yet</p>
          <Link href="/products" className="btn-primary mt-4">Start shopping</Link>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {orders.map((o) => (
            <li key={o.id}>
              <Link href={`/orders/${o.id}`} className="card p-4 flex gap-4 hover:border-ink transition">
                <div className="flex -space-x-6 shrink-0">
                  {o.items.slice(0, 3).map((i) => (
                    <div key={i.id} className="size-16 rounded-xl overflow-hidden bg-sand border-2 border-white">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {i.image && <img src={i.image} alt="" className="size-full object-cover" />}
                    </div>
                  ))}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{o.number}</span>
                    <StatusBadge status={o.status} />
                  </div>
                  <p className="text-sm text-muted truncate mt-1">{o.items.map((i) => i.name).join(", ")}</p>
                  <p className="text-xs text-muted mt-1">
                    {o.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })} · {formatINR(o.total)}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
