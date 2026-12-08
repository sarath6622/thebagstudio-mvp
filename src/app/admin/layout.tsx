import { requireAdmin } from "@/lib/auth";
import { AdminNav } from "@/components/admin/AdminNav";

export const metadata = { title: { default: "Admin", template: "%s · Admin · The Bag Studio" } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="mx-auto max-w-7xl md:px-4 md:py-6 md:flex md:gap-8">
      <AdminNav />
      <div className="flex-1 min-w-0 px-4 py-4 md:p-0">{children}</div>
    </div>
  );
}
