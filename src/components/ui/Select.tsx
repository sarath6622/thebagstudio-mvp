"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { PopoverPanel, triggerClass, usePopover } from "./popover";

export type SelectOption = { value: string; label: string; group?: string; hint?: string; disabled?: boolean };

type Props = {
  options: SelectOption[];
  /** Controlled value. Omit and use `defaultValue` for an uncontrolled form field. */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Form field name: a hidden input carries the value, so it works in plain <form action> posts. */
  name?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  /** Show a search box. Default: on when there are more than 8 options. */
  searchable?: boolean;
  searchPlaceholder?: string;
  size?: "sm" | "md" | "lg";
  pill?: boolean;
  /** Navy "a filter is applied" look (filter bars). */
  active?: boolean;
  /** Shown before the selected label, e.g. "Sort:" */
  prefix?: string;
  icon?: ReactNode;
  align?: "start" | "end";
  autoComplete?: string;
  id?: string;
  className?: string;
  title?: string;
  "aria-label"?: string;
};

/**
 * The app's dropdown (replaces every native <select>, D-041).
 * Keyboard: ↑/↓ move, Enter picks, Esc closes, typing filters (searchable) or jumps to the first match.
 * The hidden input also accepts browser autofill (e.g. state at checkout): a typed value that matches an option's
 * value or label is picked.
 */
export function Select({
  options, value, defaultValue = "", onChange, name, required, disabled, placeholder = "Select…", searchable,
  searchPlaceholder = "Search…", size = "md", pill, active, prefix, icon, align, autoComplete, id, className, title, ...aria
}: Props) {
  const [inner, setInner] = useState(defaultValue);
  const current = value ?? inner;
  const selected = options.find((o) => o.value === current);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const pop = usePopover({ align });
  const listId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const canSearch = searchable ?? options.length > 8;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q) || o.group?.toLowerCase().includes(q)) : options;
  }, [options, query]);
  const enabled = visible.filter((o) => !o.disabled);

  const choose = (v: string) => {
    if (value === undefined) setInner(v);
    setInvalid(false);
    if (v !== current) onChange?.(v);
    pop.close();
  };

  const openList = () => {
    setQuery("");
    setCursor(Math.max(0, options.filter((o) => !o.disabled).findIndex((o) => o.value === current)));
    pop.setOpen(true);
  };

  useEffect(() => {
    if (!pop.open) return;
    (canSearch ? searchRef.current : listRef.current)?.focus({ preventScroll: true });
  }, [pop.open, canSearch]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-i="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [cursor, pop.open]);

  const onListKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const d = e.key === "ArrowDown" ? 1 : -1;
      setCursor((c) => (enabled.length ? (c + d + enabled.length) % enabled.length : 0));
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setCursor(e.key === "Home" ? 0 : enabled.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (enabled[cursor]) choose(enabled[cursor].value);
    } else if (e.key === "Tab") {
      pop.close(false);
    } else if (!canSearch && e.key.length === 1 && /\S/.test(e.key)) {
      const i = enabled.findIndex((o) => o.label.toLowerCase().startsWith(e.key.toLowerCase()));
      if (i >= 0) setCursor(i);
    }
  };

  let lastGroup: string | undefined;
  const activeId = enabled[cursor] ? `${listId}-${enabled[cursor].value}` : undefined;

  return (
    <div className={cn("relative", size === "lg" ? "w-full" : "inline-flex", className)}>
      <button
        ref={pop.triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={pop.open}
        aria-controls={pop.open ? listId : undefined}
        aria-label={aria["aria-label"]}
        title={title}
        disabled={disabled}
        onClick={() => (pop.open ? pop.close(false) : openList())}
        onKeyDown={(e) => {
          if (!pop.open && ["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
            e.preventDefault();
            openList();
          }
        }}
        className={cn(triggerClass({ size, active, invalid, pill }), "w-full")}
      >
        {icon && <span className="shrink-0 text-current [&>svg]:size-4">{icon}</span>}
        <span className={cn("flex-1 min-w-0 truncate", !selected && "text-muted/80")}>
          {prefix && <span className="text-muted font-normal">{prefix} </span>}
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", pop.open && "rotate-180")} />
      </button>

      {(name || required) && (
        <input
          tabIndex={-1}
          aria-hidden
          name={name}
          required={required}
          value={current}
          autoComplete={autoComplete ?? "off"}
          onChange={(e) => {
            const v = e.target.value.trim().toLowerCase();
            const m = options.find((o) => !o.disabled && (o.value.toLowerCase() === v || o.label.toLowerCase() === v));
            if (m) choose(m.value);
          }}
          onInvalid={() => setInvalid(true)}
          className="absolute inset-x-0 bottom-0 h-px w-full opacity-0 pointer-events-none"
        />
      )}

      {pop.open && (
        <PopoverPanel panelRef={pop.panelRef} style={pop.style} className="flex flex-col min-w-48 overflow-hidden">
          {canSearch && (
            <div className="p-2 border-b border-line shrink-0">
              <div className="relative">
                <Search className="size-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(e) => { setQuery(e.target.value); setCursor(0); }}
                  onKeyDown={onListKey}
                  placeholder={searchPlaceholder}
                  role="searchbox"
                  aria-controls={listId}
                  aria-activedescendant={activeId}
                  className="w-full h-9 rounded-lg bg-cream pl-8 pr-2 text-[16px] md:text-sm outline-none focus:ring-2 focus:ring-navy/15"
                />
              </div>
            </div>
          )}
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            tabIndex={-1}
            aria-activedescendant={canSearch ? undefined : activeId}
            onKeyDown={canSearch ? undefined : onListKey}
            className="flex-1 overflow-y-auto overscroll-contain p-1 outline-none max-h-72"
          >
            {visible.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">No matches</li>}
            {visible.map((o) => {
              const header = o.group && o.group !== lastGroup ? o.group : null;
              lastGroup = o.group;
              const i = enabled.indexOf(o);
              const isSel = o.value === current;
              return (
                <li key={o.value} role="presentation">
                  {header && <p className="px-2.5 pt-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{header}</p>}
                  <div
                    id={`${listId}-${o.value}`}
                    role="option"
                    aria-selected={isSel}
                    aria-disabled={o.disabled || undefined}
                    data-i={i}
                    onPointerMove={() => i >= 0 && i !== cursor && setCursor(i)}
                    onClick={() => !o.disabled && choose(o.value)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm cursor-pointer select-none",
                      o.group && "pl-4",
                      i === cursor && i >= 0 && "bg-cream",
                      isSel && "font-semibold text-navy",
                      o.disabled && "opacity-40 cursor-not-allowed",
                    )}
                  >
                    <span className="flex-1 min-w-0">
                      <span className="block truncate">{o.label}</span>
                      {o.hint && <span className="block text-xs text-muted font-normal truncate">{o.hint}</span>}
                    </span>
                    {isSel && <Check className="size-4 shrink-0 text-navy" />}
                  </div>
                </li>
              );
            })}
          </ul>
        </PopoverPanel>
      )}
    </div>
  );
}
