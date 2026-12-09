"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

// Before the first measurement: off-screen but still focusable (visibility:hidden would block focusing the panel).
const HIDDEN: CSSProperties = { position: "fixed", top: 0, left: 0, opacity: 0, width: "max-content" };

/**
 * Anchored popover state for custom dropdowns (Select, DatePicker).
 * The panel is portalled to <body> with fixed positioning, so `overflow-hidden` cards and tables can't clip it.
 * It opens below the trigger, flips above when there's more room there, and stays inside the viewport.
 * Closes on outside pointerdown, Escape (focus returns to the trigger), and route-level unmount.
 */
export function usePopover({ align = "start", matchWidth = true }: { align?: "start" | "end"; matchWidth?: boolean } = {}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>(HIDDEN);

  const place = useCallback(() => {
    const t = triggerRef.current;
    const p = panelRef.current;
    if (!t || !p) return;
    const r = t.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 6;
    // Width = the content's own width (max-content), so it never depends on where the panel sits; Select lists are
    // at least the trigger's width and at most 24rem.
    const minWidth = matchWidth ? r.width : undefined;
    const maxWidth = matchWidth ? Math.min(vw - 16, Math.max(r.width, 384)) : vw - 16;
    const pw = Math.min(Math.max(p.offsetWidth, minWidth ?? 0), maxWidth);
    const ph = p.scrollHeight;
    const below = vh - r.bottom - gap - 8;
    const above = r.top - gap - 8;
    const up = ph > below && above > below;
    let left = align === "end" ? r.right - pw : r.left;
    left = Math.max(8, Math.min(left, vw - pw - 8));
    setStyle({
      position: "fixed",
      left,
      width: "max-content",
      minWidth,
      maxWidth,
      maxHeight: Math.max(160, up ? above : below),
      ...(up ? { bottom: vh - r.top + gap } : { top: r.bottom + gap }),
    });
  }, [align, matchWidth]);

  useLayoutEffect(() => {
    if (open) place();
    else setStyle(HIDDEN);
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const n = e.target as Node;
      if (!triggerRef.current?.contains(n) && !panelRef.current?.contains(n)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const ro = new ResizeObserver(place);
    if (panelRef.current) ro.observe(panelRef.current);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      ro.disconnect();
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }, []);

  return { open, setOpen, close, triggerRef, panelRef, style };
}

/** The floating panel itself. Render only while open. */
export function PopoverPanel({ panelRef, style, className, children, ...rest }: { panelRef: React.RefObject<HTMLDivElement | null>; style: CSSProperties; className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return createPortal(
    <div
      ref={panelRef}
      style={style}
      className={cn("z-[70] overflow-auto rounded-xl border border-line bg-white shadow-xl shadow-navy/10 animate-[pop_.12s_ease-out]", className)}
      {...rest}
    >
      {children}
    </div>,
    document.body,
  );
}

/** Shared trigger look, matching `.input` (lg), filter bars (md) and table footers (sm). */
export function triggerClass({ size = "md", active, invalid, pill }: { size?: "sm" | "md" | "lg"; active?: boolean; invalid?: boolean; pill?: boolean }) {
  return cn(
    "group relative inline-flex items-center gap-2 border bg-white text-left outline-none transition",
    "focus-visible:border-navy focus-visible:ring-2 focus-visible:ring-navy/15 disabled:opacity-50 disabled:pointer-events-none",
    size === "sm" && "h-8 rounded-lg px-2.5 text-sm",
    size === "md" && "h-10 rounded-lg px-3 text-[16px] md:text-sm",
    size === "lg" && "h-12 w-full rounded-xl px-3.5 text-[16px]",
    pill && "rounded-full",
    active ? "border-navy text-navy font-medium" : "border-line hover:border-navy/40",
    invalid && "border-red-400 ring-2 ring-red-100",
  );
}
