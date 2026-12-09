"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

function useSearchSubmit() {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const submit = () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    router.push(`/products?${params}`);
  };
  return { q, setQ, submit };
}

/** Desktop header search: always-visible field with a gold search button. */
export function SearchBar() {
  const { q, setQ, submit } = useSearchSubmit();
  return (
    <form
      role="search"
      onSubmit={(e) => { e.preventDefault(); submit(); }}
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

/*
 * Phone header search: a magnifier in the logo row opens a search row underneath (the logo stays visible).
 * Three pieces share one open state: <MobileSearchProvider> wraps the header, <MobileSearchToggle> sits in the
 * logo row, <MobileSearchRow> renders the collapsible row below it.
 * The field is always mounted (collapsed to 0 height while closed) so the tap can focus it synchronously:
 * iOS only opens the keyboard for focus() inside the tap itself.
 */
const MobileSearchCtx = createContext<{ open: boolean; setOpen: (o: boolean) => void; inputRef: React.RefObject<HTMLInputElement | null> } | null>(null);

export function MobileSearchProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  return <MobileSearchCtx.Provider value={{ open, setOpen, inputRef }}>{children}</MobileSearchCtx.Provider>;
}

const useMobileSearch = () => {
  const c = useContext(MobileSearchCtx);
  if (!c) throw new Error("MobileSearch* must be inside <MobileSearchProvider>");
  return c;
};

export function MobileSearchToggle() {
  const { open, setOpen, inputRef } = useMobileSearch();
  return (
    <button
      type="button"
      onClick={() => {
        if (open) { setOpen(false); inputRef.current?.blur(); }
        else { setOpen(true); inputRef.current?.focus({ preventScroll: true }); }
      }}
      aria-label={open ? "Close search" : "Search products"}
      aria-expanded={open}
      aria-controls="mobile-search"
      className={cn("grid place-items-center size-10 rounded-xl text-white transition-colors", open ? "bg-white/15" : "hover:bg-white/10")}
    >
      <Search className="size-[22px]" strokeWidth={2.2} />
    </button>
  );
}

export function MobileSearchRow() {
  const { open, setOpen, inputRef } = useMobileSearch();
  const { q, setQ, submit } = useSearchSubmit();
  const close = () => { setOpen(false); inputRef.current?.blur(); };
  return (
    <div id="mobile-search" className={cn("grid transition-[grid-template-rows] duration-200 ease-out", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")} aria-hidden={!open}>
      <div className="overflow-hidden">
        <form
          role="search"
          onSubmit={(e) => { e.preventDefault(); submit(); close(); }}
          className={cn("mx-4 mb-3 flex items-center h-11 rounded-xl bg-white transition-opacity duration-200 focus-within:ring-2 focus-within:ring-accent", open ? "opacity-100" : "opacity-0")}
        >
          <Search className="size-[18px] ml-3.5 shrink-0 text-muted" aria-hidden />
          <input
            ref={inputRef}
            type="search"
            value={q}
            tabIndex={open ? 0 : -1}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && close()}
            placeholder="Search bags, luggage, bottles…"
            className="flex-1 min-w-0 bg-transparent px-2.5 text-[16px] text-ink placeholder:text-muted outline-none [&::-webkit-search-cancel-button]:hidden"
            style={{ outline: "none" }} /* the rounded field already shows focus; beats the global :focus-visible ring */
            enterKeyHint="search"
            aria-label="Search products"
          />
          <button type="button" tabIndex={open ? 0 : -1} onClick={close} aria-label="Close search" className="grid place-items-center size-8 mr-1.5 rounded-full text-muted hover:text-ink hover:bg-cream">
            <X className="size-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
