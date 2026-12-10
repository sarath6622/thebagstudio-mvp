import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { InvoiceSheet } from "@/components/admin/InvoiceSheet";
import { PrintButton } from "@/components/admin/PrintButton";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "Invoice" };

export default async function Invoice({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin(); // layouts don't re-run on client navigation: every admin page checks for itself
  const { id } = await params;
  const order = await db.order.findUnique({ where: { id }, include: { items: true } });
  if (!order) notFound();
  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="print:hidden flex items-center justify-between gap-3">
        <p className="text-sm text-muted">Print this page, or save it as a PDF.</p>
        <PrintButton />
      </div>
      <InvoiceSheet order={order} />
    </div>
  );
}
