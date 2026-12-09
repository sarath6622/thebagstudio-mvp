"use client";

import { usePathname } from "next/navigation";

/** Renders shop chrome (header, footer, bottom nav) everywhere except the admin panel, which has its own shell. */
export function StoreOnly({ children }: { children: React.ReactNode }) {
  return usePathname().startsWith("/admin") ? null : <>{children}</>;
}
