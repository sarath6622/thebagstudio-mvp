"use client";

import { Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

export function SearchBar() {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const params = new URLSearchParams();
        if (q.trim()) params.set("q", q.trim());
        router.push(`/products?${params}`);
      }}
      className="flex h-11 rounded-xl bg-white focus-within:ring-2 focus-within:ring-accent overflow-hidden"
    >
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search bags, luggage, bottles…"
        className="flex-1 min-w-0 bg-transparent px-4 text-[16px] text-ink placeholder:text-muted outline-none"
        enterKeyHint="search"
        aria-label="Search products"
      />
      <button type="submit" className="w-12 grid place-items-center bg-accent text-navy hover:bg-accent-dark" aria-label="Search">
        <Search className="size-5" strokeWidth={2.4} />
      </button>
    </form>
  );
}
