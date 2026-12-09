"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

type L = { href: string; label: string; top: boolean };

/**
 * Horizontally scrolling category pills; highlights the category being viewed.
 * Sized like Material filter chips: 32px visible, 13px text, 8px apart. A ::before extends the tap area to the
 * full 48px strip height, so they stay easy to hit while looking lighter.
 */
export function CategoryStrip({ links }: { links: L[] }) {
  const path = usePathname();
  const sp = useSearchParams();
  // keep the purchase flow focused: no browsing links while paying
  if (["/cart", "/checkout", "/login", "/pay"].some((p) => path.startsWith(p))) return null;
  const current = path === "/products" ? `/products${sp.get("category") ? `?category=${sp.get("category")}` : ""}` : null;
  return (
    <nav className="mx-auto max-w-7xl px-4 flex gap-2 overflow-x-auto no-scrollbar py-2" aria-label="Categories">
      {links.map((l) => {
        const active = current === l.href && !sp.get("q");
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative shrink-0 inline-flex items-center h-8 px-3.5 rounded-full text-[13px] whitespace-nowrap border transition before:absolute before:-inset-y-2 before:inset-x-0",
              active
                ? "bg-navy border-navy text-white font-semibold"
                : l.top
                  ? "bg-white border-line font-semibold hover:border-navy"
                  : "bg-sand/60 border-transparent text-ink/80 hover:border-navy",
            )}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
