"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useCallback, useTransition } from "react";

/** URL-driven filter state, so filters are shareable and survive refresh/back. */
export function useFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, startTransition] = useTransition();

  const getList = useCallback((key: string) => (sp.get(key) ?? "").split(",").filter(Boolean), [sp]);

  const update = useCallback(
    (changes: Record<string, string | null>) => {
      const next = new URLSearchParams(sp.toString());
      for (const [k, v] of Object.entries(changes)) {
        if (v === null || v === "") next.delete(k);
        else next.set(k, v);
      }
      next.delete("page");
      startTransition(() => router.push(`${pathname}?${next}`, { scroll: false }));
    },
    [sp, router, pathname],
  );

  const toggle = useCallback(
    (key: string, value: string) => {
      const list = getList(key);
      const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
      update({ [key]: next.join(",") || null });
    },
    [getList, update],
  );

  return { sp, getList, update, toggle, pending };
}
