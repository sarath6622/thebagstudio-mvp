"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, Camera, ShoppingBag, User } from "lucide-react";
import { cn } from "@/lib/utils";

export function BottomNav({ cartCount, loggedIn }: { cartCount: number; loggedIn: boolean }) {
  const path = usePathname();
  if (path.startsWith("/admin") || path.startsWith("/pay")) return null;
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
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-line"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="grid grid-cols-5 h-16">
        {items.map(({ href, label, icon: Icon, active, badge }) => (
          <li key={label}>
            <Link
              href={href}
              className={cn(
                "h-full flex flex-col items-center justify-center gap-1 text-[11px] font-medium",
                active ? "text-brand" : "text-muted",
              )}
            >
              <span className="relative">
                <Icon className="size-5" strokeWidth={active ? 2.4 : 1.8} />
                {!!badge && (
                  <span className="absolute -top-1.5 -right-2.5 grid place-items-center min-w-4 h-4 px-1 rounded-full bg-accent text-ink text-[10px] font-bold">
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
