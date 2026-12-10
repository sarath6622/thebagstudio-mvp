"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Home, LayoutGrid, Camera, ShoppingBag, User } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Mobile tab bar. A tapped tab lights up at once (`tapped`) instead of waiting for the server render of
 * the next page; the route's loading.tsx skeleton appears at the same moment (D-045).
 */
export function BottomNav({ cartCount, loggedIn }: { cartCount: number; loggedIn: boolean }) {
  const path = usePathname();
  const [tapped, setTapped] = useState<string | null>(null);
  useEffect(() => setTapped(null), [path]);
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
  const shown = tapped ? items.map((it) => ({ ...it, active: it.href === tapped })) : items;
  return (
    <nav
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-line shadow-[0_-4px_16px_rgba(14,35,64,.06)]"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="grid grid-cols-5 h-16">
        {shown.map(({ href, label, icon: Icon, active, badge }) => (
          <li key={label}>
            <Link
              href={href}
              onClick={() => setTapped(href)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative h-full flex flex-col items-center justify-center gap-1 text-[11px] font-medium select-none",
                active ? "text-navy font-semibold" : "text-muted",
              )}
            >
              {active && <span className="absolute top-0 h-[3px] w-8 rounded-b-full bg-accent" />}
              <span className="relative transition-transform duration-100 group-active:scale-90">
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
