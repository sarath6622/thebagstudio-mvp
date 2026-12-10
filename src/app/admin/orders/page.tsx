import Link from "next/link";
import { ExportLink } from "@/components/admin/StepUp";
import { ChevronRight, Download } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { listParams, orderWhere, todayIST, type OrderFilters } from "@/lib/admin-data";
import { StatusBadge } from "@/components/StatusBadge";
import { PageHeader, TableCard, Table, EmptyRow, Pill } from "@/components/admin/table/ui";
import { SearchFilter, SelectFilter, DateRangeFilter, ClearFilters, TabFilter, SortTh, Pagination, Toolbar } from "@/components/admin/table/filters";
import { SelectionProvider, SelectAll, RowCheck } from "@/components/admin/table/selection";
import { OrdersBulk } from "@/components/admin/bulk";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "Orders" };

const SORTS = ["date", "total", "number"] as const;
const ORDER_BY: Record<(typeof SORTS)[number], (d: "asc" | "desc") => Prisma.OrderOrderByWithRelationInput> = {
  date: (d) => ({ createdAt: d }),
  total: (d) => ({ total: d }),
  number: (d) => ({ number: d }),
};
const PAY = { UPI: "UPI", CARD: "Card", NETBANKING: "Net banking", COD: "Cash on delivery" } as Record<string, string>;

export default async function AdminOrders({ searchParams }: { searchParams: Promise<OrderFilters & Record<string, string | undefined>> }) {
  await requireAdmin(); // layouts don't re-run on client navigation: every admin page checks for itself
  const sp = await searchParams;
  const { page, size, skip, sort, dir } = listParams(sp, SORTS, "date");
  const where = orderWhere(sp);
  const countWhere = orderWhere({ ...sp, status: undefined });
  const [orders, total, counts, sums] = await Promise.all([
    db.order.findMany({ where, include: { items: { select: { name: true, quantity: true, image: true } } }, orderBy: ORDER_BY[sort](dir), take: size, skip }),
    db.order.count({ where }),
    db.order.groupBy({ by: ["status"], where: countWhere, _count: true }),
    db.order.aggregate({ where, _sum: { total: true } }),
  ]);
  const countOf = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const exportQs = new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && ["q", "status", "from", "to", "pay"].includes(k)) as [string, string][]);

  const tabs = [
    { value: "", label: "All", count: counts.reduce((n, c) => n + c._count, 0) },
    { value: "PAID", label: "To ship", count: countOf("PAID") },
    { value: "OPEN", label: "In progress", count: countOf("PAID") + countOf("SHIPPED") },
    { value: "SHIPPED", label: "Shipped", count: countOf("SHIPPED") },
    { value: "DELIVERED", label: "Delivered", count: countOf("DELIVERED") },
    { value: "PENDING_PAYMENT", label: "Awaiting payment", count: countOf("PENDING_PAYMENT") },
    { value: "PAYMENT_FAILED", label: "Payment failed", count: countOf("PAYMENT_FAILED") },
    { value: "CANCELLED", label: "Cancelled", count: countOf("CANCELLED") },
    { value: "EXPIRED", label: "Expired", count: countOf("EXPIRED") },
  ];

  return (
    <>
      <PageHeader
        title="Orders"
        description={<>{total} {total === 1 ? "order" : "orders"} · {formatINR(sums._sum.total ?? 0)} total value</>}
        actions={<ExportLink href={`/admin/orders/export?${exportQs}`} className="btn-outline h-10 px-3 text-sm"><Download className="size-4" /> Export CSV</ExportLink>}
      />
      <TableCard>
        <TabFilter param="status" tabs={tabs} />
        <Toolbar>
          <SearchFilter placeholder="Search order no., customer name or phone" />
          <SelectFilter param="pay" label="Payment method" options={[{ value: "", label: "All payments" }, ...Object.entries(PAY).map(([value, label]) => ({ value, label }))]} />
          <DateRangeFilter today={todayIST()} />
          <ClearFilters params={["q", "pay", "from", "to"]} />
        </Toolbar>
        <SelectionProvider>
          <OrdersBulk />
          <Table>
            <thead>
              <tr>
                <th className="w-10"><SelectAll ids={orders.map((o) => o.id)} /></th>
                <SortTh col="number">Order</SortTh>
                <SortTh col="date">Date</SortTh>
                <th className="text-left">Customer</th>
                <th className="text-left">Items</th>
                <th className="text-left">Payment</th>
                <SortTh col="total" align="right">Total</SortTh>
                <th className="text-left">Status</th>
                <th className="text-left">Tracking</th>
                <th className="w-8"><span className="sr-only">Open</span></th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 && <EmptyRow cols={10}>No orders match these filters.</EmptyRow>}
              {orders.map((o) => {
                const qty = o.items.reduce((n, i) => n + i.quantity, 0);
                return (
                  <tr key={o.id}>
                    <td><RowCheck id={o.id} label={o.number} /></td>
                    <td className="whitespace-nowrap"><Link href={`/admin/orders/${o.id}`} className="font-semibold text-navy hover:underline">{o.number}</Link></td>
                    <td className="whitespace-nowrap">
                      <p>{o.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}</p>
                      <p className="text-xs text-muted">{o.createdAt.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}</p>
                    </td>
                    <td className="max-w-44">
                      <p className="font-medium truncate">{o.shipName}</p>
                      <p className="text-xs text-muted truncate" title={o.shipCity}>{o.shipPhone}</p>
                    </td>
                    <td className="max-w-56">
                      <div className="flex items-center gap-2">
                        <div className="flex -space-x-2 shrink-0">
                          {o.items.slice(0, 3).map((i, k) => (
                            <div key={k} className="size-8 rounded-md border-2 border-white bg-sand overflow-hidden">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              {i.image && <img src={i.image} alt="" className="size-full object-cover" />}
                            </div>
                          ))}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate">{o.items[0]?.name}</p>
                          <p className="text-xs text-muted">{qty} {qty === 1 ? "item" : "items"}{o.items.length > 1 ? ` · ${o.items.length} products` : ""}</p>
                        </div>
                      </div>
                    </td>
                    <td>{o.paymentMethod ? <Pill tone={o.paymentMethod === "COD" ? "gold" : "navy"}>{PAY[o.paymentMethod] ?? o.paymentMethod}</Pill> : <span className="text-xs text-muted">—</span>}</td>
                    <td className="text-right font-semibold tabular-nums whitespace-nowrap">{formatINR(o.total)}</td>
                    <td><StatusBadge status={o.status} /></td>
                    <td className="text-xs whitespace-nowrap max-w-32">{o.trackingNumber ? <><p className="truncate">{o.courier ?? "—"}</p><p className="text-muted truncate">{o.trackingNumber}</p></> : o.status === "PAID" ? <Link href={`/admin/orders/${o.id}`} className="text-gold-ink font-medium hover:underline">+ Add</Link> : <span className="text-muted">—</span>}</td>
                    <td><Link href={`/admin/orders/${o.id}`} className="grid place-items-center size-8 rounded-lg hover:bg-sand" aria-label={`Open ${o.number}`}><ChevronRight className="size-4" /></Link></td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </SelectionProvider>
        <Pagination page={page} pageSize={size} total={total} />
      </TableCard>
      <p className="mt-3 text-xs text-muted">Tip: tick orders to print their packing slips or update them all at once.</p>
    </>
  );
}
