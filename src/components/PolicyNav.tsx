"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { POLICY_LINKS } from "./policy-links";


/** Pills linking the policy pages to each other; the current one is highlighted. */
export function PolicyNav() {
  const path = usePathname();
  if (!POLICY_LINKS.some((l) => l.href === path)) return null;
  return (
    <nav aria-label="Policies" className="-mx-4 px-4 mb-6 flex gap-2 overflow-x-auto no-scrollbar">
      {POLICY_LINKS.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={l.href === path ? "page" : undefined}
          className={cn("chip h-9 whitespace-nowrap", l.href === path ? "bg-navy text-white border-navy" : "bg-white hover:border-navy/40")}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
