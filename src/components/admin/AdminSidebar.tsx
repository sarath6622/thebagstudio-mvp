"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard, Receipt, BarChart3, Package, Users, FolderTree, MessageSquareText, ShieldAlert,
  Store, LogOut, Menu, X, Plus, KeyRound, History, Search,
} from "lucide-react";
import { logout } from "@/actions/auth";
import { cn } from "@/lib/utils";

type Badges = { orders: number; products: number; unpaid: number; payments: number };
type NavLink = { href: string; label: string; icon: typeof LayoutDashboard; exact?: boolean; badge?: "orders" | "products" | "payments"; ownerOnly?: boolean };

const SECTIONS: { title: string; links: NavLink[] }[] = [
  {
    title: "Overview",
    links: [
      { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
      { href: "/admin/reports", label: "Reports", icon: BarChart3 },
    ],
  },
  {
    title: "Sales",
    links: [
      { href: "/admin/orders", label: "Orders", icon: Receipt, badge: "orders" },
      { href: "/admin/customers", label: "Customers", icon: Users },
      { href: "/admin/payments", label: "Payment issues", icon: ShieldAlert, badge: "payments" },
    ],
  },
  {
    title: "Catalog",
    links: [
      { href: "/admin/products", label: "Products", icon: Package, badge: "products" },
      { href: "/admin/categories", label: "Categories", icon: FolderTree },
      { href: "/admin/reviews", label: "Reviews", icon: MessageSquareText },
      { href: "/admin/search", label: "Search", icon: Search },
    ],
  },
  {
    title: "Settings",
    links: [
      { href: "/admin/team", label: "Admins & security", icon: KeyRound },
      { href: "/admin/activity", label: "Activity log", icon: History, ownerOnly: true },
    ],
  },
];

export function AdminSidebar({ user, badges }: { user: { name: string | null; phone: string; role: string }; badges: Badges }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  const title = SECTIONS.flatMap((s) => s.links).find((l) => (l.exact ? path === l.href : path.startsWith(l.href)))?.label ?? "Admin";

  return (
    <>
      {/* Mobile top bar */}
      <div className="admin-nav md:hidden sticky top-0 z-40 bg-navy text-white flex items-center gap-3 px-3 h-14">
        <button onClick={() => setOpen(true)} className="grid place-items-center size-10 rounded-lg hover:bg-white/10" aria-label="Open menu">
          <Menu className="size-5" />
        </button>
        <span className="font-semibold">{title}</span>
        <Link href="/admin/products/new" className="ml-auto grid place-items-center size-10 rounded-lg bg-accent text-navy" aria-label="Add product">
          <Plus className="size-5" />
        </Link>
      </div>

      {open && <div className="md:hidden fixed inset-0 z-40 bg-black/40" onClick={() => setOpen(false)} />}

      <aside
        className={cn(
          "admin-nav fixed inset-y-0 left-0 z-50 w-64 bg-navy text-white flex flex-col transition-transform md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
        aria-label="Admin menu"
      >
        <div className="flex items-center justify-between px-5 h-16 border-b border-white/10">
          <Link href="/admin" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/tbs-logo.webp" alt="The Bag Studio" className="h-7 w-auto" />
            <span className="text-[10px] font-semibold uppercase tracking-widest text-gold-light border border-gold-light/40 rounded px-1.5 py-0.5">Admin</span>
          </Link>
          <button onClick={() => setOpen(false)} className="md:hidden grid place-items-center size-9 rounded-lg hover:bg-white/10" aria-label="Close menu">
            <X className="size-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {SECTIONS.map((s) => (
            <div key={s.title}>
              <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/45">{s.title}</p>
              <ul className="space-y-0.5">
                {s.links.filter((l) => !l.ownerOnly || user.role === "OWNER").map(({ href, label, icon: Icon, exact, badge }) => {
                  const active = exact ? path === href : path.startsWith(href);
                  const n = badge ? badges[badge] : 0;
                  return (
                    <li key={href}>
                      <Link
                        href={href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "relative flex items-center gap-3 rounded-lg px-3 h-10 text-sm font-medium transition",
                          active ? "bg-white/12 text-white" : "text-white/75 hover:bg-white/8 hover:text-white",
                        )}
                      >
                        {active && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-accent" />}
                        <Icon className="size-[18px]" />
                        <span className="flex-1">{label}</span>
                        {n > 0 && (
                          <span
                            className={cn(
                              "min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold grid place-items-center",
                              badge === "orders" ? "bg-accent text-navy" : "bg-red-500 text-white",
                            )}
                            title={badge === "orders" ? `${n} to pack & ship` : badge === "payments" ? `${n} payment issues to check` : `${n} out of stock`}
                          >
                            {n}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/10 p-3 space-y-1">
          <Link href="/" className="flex items-center gap-3 rounded-lg px-3 h-10 text-sm text-white/75 hover:bg-white/8 hover:text-white">
            <Store className="size-[18px]" /> View store
          </Link>
          <div className="flex items-center gap-3 rounded-lg px-3 py-2">
            <span className="grid place-items-center size-8 rounded-full bg-accent text-navy text-sm font-bold">
              {(user.name ?? "A").slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium truncate">{user.name ?? "Admin"}</p>
              <p className="text-xs text-white/50 truncate">{user.phone}</p>
            </div>
            <form action={logout}>
              <button className="grid place-items-center size-8 rounded-lg text-white/60 hover:bg-white/10 hover:text-white" aria-label="Log out" title="Log out">
                <LogOut className="size-4" />
              </button>
            </form>
          </div>
        </div>
      </aside>
    </>
  );
}
