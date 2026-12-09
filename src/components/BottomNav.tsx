"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, Camera, ShoppingBag, User } from "lucide-react";
import { cn } from "@/lib/utils";

export function BottomNav({ cartCount, loggedIn }: { cartCount: number; loggedIn: boolean }) {
  const path = usePathname();
  if (["/admin", "/pay", "/checkout"].some((p) => path.startsWith(p))) return null;
  const items = [
    { href: "/", label: "Home", icon: Home, active: path === "/" },
    { href: "/products", label: "Shop", icon: LayoutGrid, active: path.startsWith("/products") },
    { href: "/community", label: "Community", icon: Camera, active: path.startsWith("/community") },
    { href: "/cart", label: "Cart", icon: ShoppingBag, active: path === "/cart", badge: cartCount },
    {
      href: loggedIn ? "/account" : "/login",
      label: loggedIn ? "You" : "Log in",
      icon: User,
      active: ["/account", "/orders", "/login"].some((p) => path.startsWith(p)),
    },
  ];
  return (
    <nav
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-line shadow-[0_-4px_16px_rgba(14,35,64,.06)]"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="grid grid-cols-5 h-16">
        {items.map(({ href, label, icon: Icon, active, badge }) => (
          <li key={label}>
            <Link
              href={href}
              className={cn(
                "relative h-full flex flex-col items-center justify-center gap-1 text-[11px] font-medium",
                active ? "text-navy font-semibold" : "text-muted",
              )}
            >
              {active && <span className="absolute top-0 h-[3px] w-8 rounded-b-full bg-accent" />}
              <span className="relative">
                <Icon className="size-5" strokeWidth={active ? 2.4 : 1.8} />
                {!!badge && (
                  <span className="absolute -top-1.5 -right-2.5 grid place-items-center min-w-4 h-4 px-1 rounded-full bg-accent text-navy text-[10px] font-bold ring-2 ring-white">
                    {badge}
                  </span>
                )}
              </span>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
