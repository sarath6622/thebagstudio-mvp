import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Package, LayoutDashboard, LogOut, Sparkles } from "lucide-react";
import { currentVersion } from "@/data/releases";
import { requireUser } from "@/lib/auth";
import { logout } from "@/actions/auth";
import { maskPhone } from "@/lib/phone";
import { NameEditor } from "@/components/NameEditor";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountPage() {
  const user = await requireUser("/account");
  return (
    <div className="mx-auto max-w-lg px-4 py-6 md:py-10 space-y-4">
      <div className="card p-5 flex items-center gap-4">
        <span className="grid place-items-center size-14 rounded-full bg-brand text-cream font-display text-2xl">
          {(user.name ?? "U")[0].toUpperCase()}
        </span>
        <div className="flex-1 min-w-0">
          <NameEditor name={user.name ?? ""} />
          <p className="text-sm text-muted">{maskPhone(user.phone)}</p>
        </div>
      </div>
      <nav className="card divide-y divide-line">
        <Row href="/orders" icon={<Package className="size-5" />} label="Your orders" />
        {user.role === "ADMIN" && <Row href="/admin" icon={<LayoutDashboard className="size-5" />} label="Admin panel" />}
        <Row href="/releases" icon={<Sparkles className="size-5" />} label={`What's new · v${currentVersion}`} />
      </nav>
      <form action={logout}>
        <button className="btn-outline w-full h-12 text-red-700">
          <LogOut className="size-4" /> Log out
        </button>
      </form>
    </div>
  );
}

function Row({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-5 py-4 hover:bg-sand/40">
      <span className="text-brand">{icon}</span>
      <span className="flex-1 font-medium">{label}</span>
      <ChevronRight className="size-4 text-muted" />
    </Link>
  );
}
