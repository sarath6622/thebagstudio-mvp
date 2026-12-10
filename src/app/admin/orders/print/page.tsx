import { db } from "@/lib/db";
import { InvoiceSheet } from "@/components/admin/InvoiceSheet";
import { PrintButton } from "@/components/admin/PrintButton";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "Packing slips" };

/** Several invoices / packing slips at once (from the orders table's bulk actions), one per printed page. */
export default async function PrintMany({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  await requireAdmin(); // layouts don't re-run on client navigation: every admin page checks for itself
  const { ids = "" } = await searchParams;
  const list = ids.split(",").filter(Boolean).slice(0, 200);
  const orders = await db.order.findMany({ where: { id: { in: list } }, include: { items: true }, orderBy: { createdAt: "asc" } });
  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="print:hidden flex items-center justify-between gap-3">
        <p className="text-sm text-muted">{orders.length} packing {orders.length === 1 ? "slip" : "slips"}, one per page.</p>
        <PrintButton />
      </div>
      {orders.length === 0 && <p className="text-sm text-muted">No orders selected.</p>}
      {orders.map((o) => <InvoiceSheet key={o.id} order={o} />)}
    </div>
  );
}
