import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { readDocument } from "@/lib/invoices";
import { TaxDocumentSheet } from "@/components/TaxDocumentSheet";
import { PrintButton } from "@/components/admin/PrintButton";

export const metadata = { title: "Tax invoice" };

/** The customer's own tax invoice and credit notes (D-082): print or save as PDF. Only their own orders. */
export default async function CustomerInvoice({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/orders/${id}/invoice`);
  const order = await db.order.findFirst({ where: { id, userId: user.id }, select: { id: true, number: true, invoices: { orderBy: { issuedAt: "asc" } } } });
  if (!order) notFound();
  const docs = order.invoices.map(readDocument);
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:py-10 space-y-4 print:p-0">
      <div className="print:hidden flex items-center justify-between gap-3">
        <Link href={`/orders/${order.id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-navy">
          <ArrowLeft className="size-4" /> Order {order.number}
        </Link>
        {docs.length > 0 && <PrintButton />}
      </div>
      {docs.length === 0 ? (
        <p className="card p-5 text-sm">Your tax invoice will be here once the order ships.</p>
      ) : (
        <>
          <p className="print:hidden text-sm text-muted">Tap Print, then choose “Save as PDF” to keep a copy.</p>
          {docs.map((d) => <TaxDocumentSheet key={d.number} doc={d} />)}
        </>
      )}
    </div>
  );
}
