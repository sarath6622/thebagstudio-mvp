import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PackingSlip } from "@/components/admin/PackingSlip";
import { TaxDocumentSheet } from "@/components/TaxDocumentSheet";
import { PrintButton } from "@/components/admin/PrintButton";
import { requireAdmin } from "@/lib/auth";
import { readDocument } from "@/lib/invoices";

export const metadata = { title: "Invoice" };

/** The order's tax invoice and credit notes (D-082), one per printed page; before it ships, its packing slip. */
export default async function Invoice({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin(); // layouts don't re-run on client navigation: every admin page checks for itself
  const { id } = await params;
  const order = await db.order.findUnique({ where: { id }, include: { items: true, invoices: { orderBy: { issuedAt: "asc" } } } });
  if (!order) notFound();
  const docs = order.invoices.map(readDocument);
  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="print:hidden flex items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {docs.length
            ? `${docs.length === 1 ? "Tax invoice" : `Tax invoice and ${docs.length - 1} credit ${docs.length === 2 ? "note" : "notes"}`}. Print this page, or save it as a PDF.`
            : "Packing slip. The tax invoice is issued when you mark the order shipped."}
        </p>
        <PrintButton />
      </div>
      {docs.length ? docs.map((d) => <TaxDocumentSheet key={d.number} doc={d} />) : <PackingSlip order={order} />}
    </div>
  );
}
