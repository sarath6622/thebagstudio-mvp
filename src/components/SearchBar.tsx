"use client";

import { ArrowUpLeft, Clock, LayoutGrid, Search, TrendingUp, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import type { Suggestions } from "@/lib/search";
import { forgetSearch } from "@/actions/history";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";

/*
 * Search box with suggestions while typing (D-083). Both the desktop bar and the phone row use
 * `useSearchBox`: it owns the text, fetches /api/search/suggest after a short pause, and implements the
 * ARIA combobox pattern (arrow keys move through the list, Enter opens the highlighted row, Escape closes it).
 * An empty, focused box shows the shopper's recent searches (D-085), then trending and popular ones (D-084). Picking a product from the list is
 * logged as a search with a click (`logSearchBeacon`); the results page logs ordinary searches.
 */

/** Tell the search log about a search; sendBeacon survives the navigation that follows. */
export function logSearchBeacon(body: Record<string, unknown>) {
  const data = JSON.stringify(body);
  if (!navigator.sendBeacon?.("/api/search/log", data)) {
    void fetch("/api/search/log", { method: "POST", body: data, keepalive: true }).catch(() => {});
  }
}

const MIN_CHARS = 2;
const PAUSE_MS = 180;

/** Suggestions for `q`, fetched after a pause in typing; an older request is cancelled by a newer one. */
function useSuggestions(q: string, enabled: boolean) {
  const [data, setData] = useState<{ key: string; value: Suggestions } | null>(null);
  const cache = useRef(new Map<string, Suggestions>());
  const key = q.replace(/\s+/g, " ").replace(/^ /, "").toLowerCase(); // a trailing space matters (word finished)

  const wanted = key.trim() === "" || key.trim().length >= MIN_CHARS; // empty = popular searches

  useEffect(() => {
    if (!enabled || !wanted) return;
    const hit = cache.current.get(key);
    if (hit) return setData({ key, value: hit });
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search/suggest?${new URLSearchParams({ q: key })}`, { signal: ctrl.signal });
        if (!res.ok) return; // rate-limited or offline: just no suggestions
        const value = (await res.json()) as Suggestions;
        cache.current.set(key, value);
        setData({ key, value });
      } catch {
        // aborted by newer typing, or offline
      }
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [key, enabled, wanted]);

  // Keep showing the last answer while the next one loads (no flicker), but nothing for one letter, and
  // never an old typed answer under an empty box (or the other way round).
  if (!enabled || !wanted || !data || (data.key.trim() === "") !== (key.trim() === "")) return null;
  return data.value;
}

/** The shopper's own recent searches (D-085), fetched each time the box opens empty; personal, so never cached. */
function useRecent(wanted: boolean) {
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    if (!wanted) return;
    const ctrl = new AbortController();
    fetch("/api/search/recent", { signal: ctrl.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { searches?: string[] } | null) => d?.searches && setRecent(d.searches))
      .catch(() => {});
    return () => ctrl.abort();
  }, [wanted]);
  const remember = (text: string) => {
    const t = text.trim().toLowerCase().replace(/\s+/g, " ");
    if (t) setRecent((r) => [t, ...r.filter((x) => x !== t)].slice(0, 5));
  };
  const forget = (text: string | null) => {
    setRecent((r) => (text === null ? [] : r.filter((x) => x !== text)));
    void (text === null ? forgetSearch() : forgetSearch(text)).catch(() => {});
  };
  return { recent, remember, forget };
}

type Item =
  | { kind: "query"; text: string; section: "recent" | "trending" | "popular" | null }
  | { kind: "category"; text: string; parent: string | null; href: string }
  | { kind: "product"; text: string; href: string; image: string | null; price: number; inStock: boolean }
  | { kind: "all"; text: string };

function toItems(s: Suggestions | null, q: string, recent: string[]): Item[] {
  const empty = q.trim() === "";
  const mine = empty ? recent.map((text): Item => ({ kind: "query", text, section: "recent" })) : [];
  if (!s) return mine;
  const notMine = (t: string) => !empty || !recent.includes(t);
  const items: Item[] = [
    ...mine,
    ...s.trending.filter(notMine).map((text): Item => ({ kind: "query", text, section: "trending" })),
    ...s.queries.filter(notMine).map((text): Item => ({ kind: "query", text, section: empty ? "popular" : null })),
    ...s.categories.map((c): Item => ({ kind: "category", text: c.name, parent: c.parentName, href: `/products?category=${c.slug}` })),
    ...s.products.map((p): Item => ({ kind: "product", text: p.name, href: `/products/${p.slug}`, image: p.image, price: p.price, inStock: p.inStock })),
  ];
  if (items.length && !empty) items.push({ kind: "all", text: s.corrected ?? q.trim() });
  return items;
}

function useSearchBox({ onDone, onEscape }: { onDone?: () => void; onEscape?: () => void } = {}) {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const data = useSuggestions(q, open);
  const { recent, remember, forget } = useRecent(open && q.trim() === "");
  const items = useMemo(() => toItems(data, q, recent), [data, q, recent]);
  const show = open && items.length > 0;

  const go = (href: string) => {
    setOpen(false);
    setActive(-1);
    onDone?.();
    router.push(href);
  };
  const search = (text: string) => {
    const t = text.trim();
    setQ(t);
    remember(t);
    go(t ? `/products?${new URLSearchParams({ q: t })}` : "/products");
  };
  const pick = (item: Item) => {
    if (item.kind === "query" || item.kind === "all") return search(item.text);
    if (item.kind === "product") logSearchBeacon({ type: "search", q, source: "suggest", slug: item.href.split("/").pop() });
    go(item.href);
  };
  /** ↖ on a suggested search: put it in the box to keep typing. */
  const fill = (text: string) => {
    setQ(`${text} `);
    setActive(-1);
  };

  const inputProps = {
    value: q,
    role: "combobox",
    "aria-autocomplete": "list" as const,
    "aria-expanded": show,
    "aria-controls": listId,
    "aria-activedescendant": show && active >= 0 ? `${listId}-${active}` : undefined,
    autoComplete: "off",
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setQ(e.target.value);
      setOpen(true);
      setActive(-1);
    },
    onFocus: () => setOpen(true),
    onBlur: () => setOpen(false),
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Escape") {
        if (show) {
          e.preventDefault(); // a search field clears itself on Escape; first just close the list
          setOpen(false);
        } else onEscape?.();
        return;
      }
      if (!show) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActive((a) => (a + 1) % items.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActive((a) => (a <= 0 ? items.length - 1 : a - 1));
      }
    },
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (show && active >= 0) pick(items[active]);
    else search(q);
  };

  const list = (className: string) => (
    <>
      <span className="sr-only" aria-live="polite">{show && q.trim() ? `${items.length} suggestions. Use up and down arrows to choose.` : ""}</span>
      {show && (
        <SuggestionList
          id={listId}
          items={items}
          active={active}
          q={q}
          pick={pick}
          fill={fill}
          forget={(text) => {
            forget(text);
            setActive(-1);
          }}
          className={className}
        />
      )}
    </>
  );

  return { inputProps, onSubmit, list };
}

/** "cop" + "copper bottle" → "cop" plain + "per bottle" bold, the way big stores show what a suggestion adds. */
function Completion({ text, q }: { text: string; q: string }) {
  const typed = q.trim().toLowerCase();
  if (!typed || !text.startsWith(typed)) return <b className="font-semibold">{text}</b>;
  return (
    <>
      {typed}
      <b className="font-semibold">{text.slice(typed.length)}</b>
    </>
  );
}

function SuggestionList({
  id, items, active, q, pick, fill, forget, className,
}: {
  id: string; items: Item[]; active: number; q: string; pick: (i: Item) => void; fill: (text: string) => void;
  forget: (text: string | null) => void; className: string;
}) {
  const row = (i: number) => ({
    id: `${id}-${i}`,
    role: "option",
    "aria-selected": i === active,
    onClick: () => pick(items[i]),
    className: cn("flex items-center gap-3 px-3.5 min-h-11 cursor-pointer", i === active ? "bg-cream" : "hover:bg-cream"),
  });
  const heading = (text: string, clear?: () => void) => (
    <div role="presentation" className="flex items-center justify-between px-3.5 pt-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
      {text}
      {clear && (
        // The account page has the keyboard-reachable way to clear history; this is the quick one.
        <button type="button" tabIndex={-1} onClick={clear} className="normal-case tracking-normal text-xs font-medium underline underline-offset-2 hover:text-ink">
          Clear
        </button>
      )}
    </div>
  );
  const sectionOf = (it: Item) => (it.kind === "query" ? it.section : it.kind);
  const TITLES: Record<string, string> = { recent: "Recent searches", trending: "Trending", popular: "Popular searches", category: "Categories", product: "Products" };

  return (
    <div
      id={id}
      role="listbox"
      aria-label="Search suggestions"
      // Keep focus in the search box while tapping a row (a blur would close the list before the tap lands).
      onMouseDown={(e) => e.preventDefault()}
      className={cn("absolute top-full z-50 max-h-[70vh] overflow-y-auto overscroll-contain rounded-xl border border-line bg-white py-1.5 text-ink text-[15px] shadow-xl", className)}
    >
      {items.map((it, i) => (
        <div key={`${it.kind}-${it.text}-${i}`} role="presentation">
          {(() => {
            const sec = sectionOf(it);
            return sec && TITLES[sec] && (i === 0 || sectionOf(items[i - 1]) !== sec) ? heading(TITLES[sec], sec === "recent" ? () => forget(null) : undefined) : null;
          })()}
          {it.kind === "query" && (
            <div {...row(i)}>
              {it.section === "recent" ? (
                <Clock className="size-4 shrink-0 text-muted" aria-hidden />
              ) : it.section === "trending" ? (
                <TrendingUp className="size-4 shrink-0 text-muted" aria-hidden />
              ) : (
                <Search className="size-4 shrink-0 text-muted" aria-hidden />
              )}
              <span className="flex-1 min-w-0 truncate">{it.section ? it.text : <Completion text={it.text} q={q} />}</span>
              {it.section === "recent" && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-hidden // like ↖: not part of the option's name; the account page clears history accessibly
                  onClick={(e) => {
                    e.stopPropagation();
                    forget(it.text);
                  }}
                  className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-sand hover:text-ink"
                  title="Remove from recent searches"
                >
                  <X className="size-4" />
                </button>
              )}
              <button
                type="button"
                tabIndex={-1}
                aria-hidden
                onClick={(e) => {
                  e.stopPropagation();
                  fill(it.text);
                }}
                className="-mr-1.5 grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-sand hover:text-ink"
                title="Use this search and keep typing"
              >
                <ArrowUpLeft className="size-4" />
              </button>
            </div>
          )}
          {it.kind === "category" && (
            <div {...row(i)}>
              <LayoutGrid className="size-4 shrink-0 text-muted" aria-hidden />
              <span className="flex-1 min-w-0 truncate">
                {it.text}
                {it.parent && <span className="text-muted"> in {it.parent}</span>}
              </span>
            </div>
          )}
          {it.kind === "product" && (
            <div {...row(i)} className={cn(row(i).className, "py-1.5")}>
              <span className="size-11 shrink-0 overflow-hidden rounded-lg bg-sand">
                {it.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.image} alt="" loading="lazy" className="size-full object-cover" />
                )}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block truncate text-sm">{it.text}</span>
                <span className="block text-sm font-semibold">
                  {formatINR(it.price)}
                  {!it.inStock && <span className="ml-2 text-xs font-normal text-muted">Out of stock</span>}
                </span>
              </span>
            </div>
          )}
          {it.kind === "all" && (
            <div {...row(i)} className={cn(row(i).className, "mt-1 border-t border-line text-sm text-brand font-medium")}>
              See all results for “{it.text}”
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** Desktop header search: always-visible field with a yellow search button. */
export function SearchBar() {
  const { inputProps, onSubmit, list } = useSearchBox();
  return (
    <div className="relative">
      <form
        role="search"
        onSubmit={onSubmit}
        className="flex h-11 rounded-xl bg-white focus-within:ring-2 focus-within:ring-accent overflow-hidden"
      >
        <input
          {...inputProps}
          type="search"
          placeholder="Search bags, luggage, bottles…"
          className="flex-1 min-w-0 bg-transparent px-4 text-[16px] text-ink placeholder:text-muted outline-none"
          enterKeyHint="search"
          aria-label="Search products"
        />
        <button type="submit" className="w-12 grid place-items-center bg-accent text-navy hover:bg-accent-dark" aria-label="Search">
          <Search className="size-5" strokeWidth={2.4} />
        </button>
      </form>
      {list("left-0 right-0 mt-1.5")}
    </div>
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
  const close = () => { setOpen(false); inputRef.current?.blur(); };
  const { inputProps, onSubmit, list } = useSearchBox({ onDone: close, onEscape: close });
  return (
    <div className="relative">
      <div id="mobile-search" className={cn("grid transition-[grid-template-rows] duration-200 ease-out", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")} aria-hidden={!open}>
        <div className="overflow-hidden">
          <form
            role="search"
            onSubmit={onSubmit}
            className={cn("mx-4 mb-3 flex items-center h-11 rounded-xl bg-white transition-opacity duration-200 focus-within:ring-2 focus-within:ring-accent", open ? "opacity-100" : "opacity-0")}
          >
            <Search className="size-[18px] ml-3.5 shrink-0 text-muted" aria-hidden />
            <input
              {...inputProps}
              ref={inputRef}
              type="search"
              tabIndex={open ? 0 : -1}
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
      {/* Outside the collapsing row (its overflow-hidden would clip the list). */}
      {open && list("left-4 right-4 -mt-1.5")}
    </div>
  );
}
