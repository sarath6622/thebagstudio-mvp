import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { StepUpDialog } from "@/components/admin/StepUp";

export const metadata = { title: { default: "Admin", template: "%s · Admin · The Bag Studio" } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  const [toShip, outOfStock, unpaid, paymentIssues] = await Promise.all([
    db.order.count({ where: { status: "PAID" } }),
    db.product.count({ where: { active: true, stock: 0 } }),
    db.order.count({ where: { status: { in: ["PENDING_PAYMENT", "PAYMENT_FAILED"] } } }),
    db.paymentIssue.count({ where: { status: "open" } }),
  ]);
  return (
    <div className="min-h-dvh bg-cream md:pl-64 print:pl-0">
      <AdminSidebar user={{ name: user.name, phone: user.phone, role: user.role }} badges={{ orders: toShip, products: outOfStock, unpaid, payments: paymentIssues }} />
      <div className="px-4 py-5 md:px-8 md:py-8 max-w-[1680px]">{children}</div>
      <StepUpDialog />
    </div>
  );
}
