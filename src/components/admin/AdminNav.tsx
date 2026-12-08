"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Package, FolderTree, Receipt, MessageSquareText, Store } from "lucide-react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/categories", label: "Categories", icon: FolderTree },
  { href: "/admin/orders", label: "Orders", icon: Receipt },
  { href: "/admin/reviews", label: "Reviews", icon: MessageSquareText },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <aside className="md:w-52 shrink-0">
      <nav className="sticky top-0 md:top-32 z-30 bg-cream border-b border-line md:border-0 flex md:flex-col gap-1 overflow-x-auto no-scrollbar px-4 py-2 md:p-0">
        <p className="hidden md:block text-xs font-semibold uppercase tracking-wider text-muted px-3 mb-2">Admin</p>
        {LINKS.map(({ href, label, icon: Icon, exact }) => {
          const active = exact ? path === href : path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-2.5 rounded-full md:rounded-xl px-3 h-9 md:h-10 text-sm font-medium shrink-0",
                active ? "bg-ink text-cream" : "hover:bg-sand",
              )}
            >
              <Icon className="size-4" /> {label}
            </Link>
          );
        })}
        <Link href="/" className="flex items-center gap-2.5 rounded-full md:rounded-xl px-3 h-9 md:h-10 text-sm text-muted hover:bg-sand shrink-0 md:mt-4">
          <Store className="size-4" /> View store
        </Link>
      </nav>
    </aside>
  );
}
