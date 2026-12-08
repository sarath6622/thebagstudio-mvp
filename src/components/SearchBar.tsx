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
      className="flex h-10 rounded-full border border-line bg-white focus-within:border-ink focus-within:ring-2 focus-within:ring-ink/10 overflow-hidden"
    >
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search backpacks, totes, bottles…"
        className="flex-1 min-w-0 bg-transparent px-4 text-[16px] md:text-sm outline-none"
        enterKeyHint="search"
        aria-label="Search products"
      />
      <button type="submit" className="px-4 bg-accent hover:bg-accent-dark" aria-label="Search">
        <Search className="size-4" />
      </button>
    </form>
  );
}
