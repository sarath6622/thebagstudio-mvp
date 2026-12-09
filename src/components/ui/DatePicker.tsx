"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { PopoverPanel, triggerClass, usePopover } from "./popover";

/*
 * Custom date controls (D-041): no native <input type="date"> anywhere.
 * Dates are plain "YYYY-MM-DD" strings (calendar dates, no timezone), matching the URL filters and server code.
 * Pass `today` from the server (IST) so server and browser agree on what "today" is.
 */

const toDate = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
export function addDays(s: string, n: number) {
  const d = toDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}
function addMonths(s: string, n: number) {
  const d = toDate(s.slice(0, 8) + "01");
  d.setUTCMonth(d.getUTCMonth() + n);
  return iso(d);
}
export function formatDay(s: string, year = true) {
  return toDate(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
}
const localToday = () => {
  const d = new Date();
  return iso(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())));
};
const WEEK = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

type CalendarProps = {
  /** Any day in the month to show. */
  month: string;
  onMonth: (m: string) => void;
  today: string;
  min?: string;
  max?: string;
  from?: string;
  to?: string;
  /** Hovered day while picking a range end, for the preview band. */
  onHover?: (d: string | null) => void;
  onPick: (d: string) => void;
};

/** One month grid. Arrow keys move by day/week, PageUp/PageDown by month, Enter picks. */
export function Calendar({ month, onMonth, today, min, max, from, to, onHover, onPick }: CalendarProps) {
  const first = month.slice(0, 8) + "01";
  const lead = toDate(first).getUTCDay();
  const daysIn = new Date(Date.UTC(+first.slice(0, 4), +first.slice(5, 7), 0)).getUTCDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => addDays(first, i))];
  const [focus, setFocus] = useState(from && from.slice(0, 7) === first.slice(0, 7) ? from : today.slice(0, 7) === first.slice(0, 7) ? today : first);
  const gridRef = useRef<HTMLDivElement>(null);
  const kbd = useRef(false);
  const tabDay = focus.slice(0, 7) === first.slice(0, 7) ? focus : first;
  const out = (d: string) => (min && d < min) || (max && d > max);
  const lo = from && to ? (from < to ? from : to) : from;
  const hi = from && to ? (from < to ? to : from) : undefined;

  useEffect(() => {
    if (kbd.current) gridRef.current?.querySelector<HTMLElement>(`[data-day="${focus}"]`)?.focus();
  }, [focus, month]);

  const move = (d: string) => {
    kbd.current = true;
    setFocus(d);
    if (d.slice(0, 7) !== first.slice(0, 7)) onMonth(d);
  };

  return (
    <div className="w-[17.5rem] select-none">
      <div className="flex items-center justify-between mb-2">
        <button type="button" onClick={() => onMonth(addMonths(first, -1))} disabled={!!min && addMonths(first, -1).slice(0, 7) < min.slice(0, 7)} className="grid place-items-center size-8 rounded-lg hover:bg-cream disabled:opacity-30" aria-label="Previous month">
          <ChevronLeft className="size-4" />
        </button>
        <p className="text-sm font-semibold" aria-live="polite">{toDate(first).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</p>
        <button type="button" onClick={() => onMonth(addMonths(first, 1))} disabled={!!max && addMonths(first, 1) > max} className="grid place-items-center size-8 rounded-lg hover:bg-cream disabled:opacity-30" aria-label="Next month">
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] font-medium text-muted mb-1">
        {WEEK.map((w) => <span key={w} className="h-7 grid place-items-center">{w}</span>)}
      </div>
      <div
        ref={gridRef}
        role="grid"
        className="grid grid-cols-7 gap-y-0.5"
        onMouseLeave={() => onHover?.(null)}
        onKeyDown={(e) => {
          const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
          if (e.key in step) { e.preventDefault(); move(addDays(tabDay, step[e.key])); }
          else if (e.key === "PageUp" || e.key === "PageDown") { e.preventDefault(); move(addMonths(tabDay, e.key === "PageUp" ? -1 : 1)); }
        }}
      >
        {cells.map((d, i) => {
          if (!d) return <span key={`b${i}`} />;
          const disabled = !!out(d);
          const end = d === lo || d === hi;
          const inside = !!lo && !!hi && d > lo && d < hi;
          const col = i % 7;
          return (
            <div
              key={d}
              className={cn(
                "relative h-9 grid place-items-center",
                inside && "bg-data/10",
                lo && hi && lo !== hi && d === lo && "bg-linear-to-r from-transparent from-50% to-data/10 to-50%",
                lo && hi && lo !== hi && d === hi && "bg-linear-to-l from-transparent from-50% to-data/10 to-50%",
                inside && col === 0 && "rounded-l-lg",
                inside && col === 6 && "rounded-r-lg",
              )}
            >
              <button
                type="button"
                data-day={d}
                tabIndex={d === tabDay ? 0 : -1}
                disabled={disabled}
                aria-pressed={end}
                aria-current={d === today ? "date" : undefined}
                aria-label={formatDay(d)}
                onClick={() => { kbd.current = false; setFocus(d); onPick(d); }}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!disabled) onPick(d); } }}
                onMouseEnter={() => onHover?.(d)}
                onFocus={() => onHover?.(d)}
                className={cn(
                  "relative size-9 rounded-lg text-sm tabular-nums outline-none",
                  "focus-visible:ring-2 focus-visible:ring-navy/30",
                  end ? "bg-navy text-white font-semibold" : "hover:bg-cream",
                  disabled && "text-muted/40 hover:bg-transparent cursor-not-allowed",
                  d === today && !end && "font-semibold text-navy",
                )}
              >
                {+d.slice(8)}
                {d === today && <span className={cn("absolute bottom-1 left-1/2 -translate-x-1/2 size-1 rounded-full", end ? "bg-white" : "bg-accent-dark")} />}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type Size = "sm" | "md" | "lg";

/** Single date. With `name`, a hidden input posts the value in forms. */
export function DatePicker({
  value, defaultValue = "", onChange, name, required, min, max, today, placeholder = "Pick a date", size = "lg", clearable = true, className, "aria-label": ariaLabel,
}: {
  value?: string; defaultValue?: string; onChange?: (v: string) => void; name?: string; required?: boolean; min?: string; max?: string;
  today?: string; placeholder?: string; size?: Size; clearable?: boolean; className?: string; "aria-label"?: string;
}) {
  const [inner, setInner] = useState(defaultValue);
  const current = value ?? inner;
  const t = today ?? localToday();
  const [month, setMonth] = useState(current || t);
  const pop = usePopover({ matchWidth: false });
  const set = (v: string) => { if (value === undefined) setInner(v); onChange?.(v); };

  return (
    <div className={cn("relative", size === "lg" ? "w-full" : "inline-flex", className)}>
      <button ref={pop.triggerRef} type="button" aria-haspopup="dialog" aria-expanded={pop.open} aria-label={ariaLabel}
        onClick={() => { setMonth(current || t); pop.setOpen(!pop.open); }}
        className={cn(triggerClass({ size }), "w-full")}>
        <CalendarDays className="size-4 shrink-0 text-muted" />
        <span className={cn("flex-1 truncate", !current && "text-muted/80")}>{current ? formatDay(current) : placeholder}</span>
      </button>
      {name && <input type="hidden" name={name} value={current} required={required} />}
      {pop.open && (
        <PopoverPanel panelRef={pop.panelRef} style={pop.style} role="dialog" aria-label="Choose date" className="p-3">
          <Calendar month={month} onMonth={setMonth} today={t} min={min} max={max} from={current || undefined} onPick={(d) => { set(d); pop.close(); }} />
          <div className="flex justify-between gap-2 mt-2 pt-2 border-t border-line">
            <button type="button" onClick={() => { if (!(min && t < min) && !(max && t > max)) { set(t); pop.close(); } }} className="h-8 px-2.5 rounded-lg text-sm font-medium text-navy hover:bg-cream">Today</button>
            {clearable && current && <button type="button" onClick={() => { set(""); pop.close(); }} className="h-8 px-2.5 rounded-lg text-sm text-muted hover:bg-cream hover:text-ink">Clear</button>}
          </div>
        </PopoverPanel>
      )}
    </div>
  );
}

export type DateRange = { from: string; to: string };
export type RangePreset = { label: string } & DateRange;

/** Standard presets ending today. */
export function rangePresets(today: string): RangePreset[] {
  return [
    { label: "Today", from: today, to: today },
    { label: "Yesterday", from: addDays(today, -1), to: addDays(today, -1) },
    { label: "Last 7 days", from: addDays(today, -6), to: today },
    { label: "Last 30 days", from: addDays(today, -29), to: today },
    { label: "This month", from: today.slice(0, 8) + "01", to: today },
    { label: "Last month", from: addMonths(today, -1), to: addDays(today.slice(0, 8) + "01", -1) },
    { label: "Last 90 days", from: addDays(today, -89), to: today },
  ];
}

/** Human label for a range: preset name, "1 – 9 Dec 2026", "From 1 Dec 2026", or the placeholder. */
export function rangeLabel({ from, to }: Partial<DateRange>, presets: RangePreset[] = [], placeholder = "Any date") {
  const p = presets.find((x) => x.from === from && x.to === to);
  if (p) return p.label;
  if (from && to) {
    if (from === to) return formatDay(from);
    const sameYear = from.slice(0, 4) === to.slice(0, 4);
    return `${formatDay(from, !sameYear)} – ${formatDay(to)}`;
  }
  if (from) return `From ${formatDay(from)}`;
  if (to) return `Until ${formatDay(to)}`;
  return placeholder;
}

/**
 * Date range: presets on the left (top on phones), a month calendar on the right.
 * First click sets the start, second click the end (either order) and applies. Presets apply at once.
 */
export function DateRangePicker({
  value, onChange, today, presets, min, max, placeholder = "Any date", size = "md", align = "start", className,
}: {
  value: Partial<DateRange>; onChange: (r: DateRange | null) => void; today: string; presets?: RangePreset[];
  min?: string; max?: string; placeholder?: string; size?: Size; align?: "start" | "end"; className?: string;
}) {
  const list = presets ?? rangePresets(today);
  const pop = usePopover({ align, matchWidth: false });
  const [draft, setDraft] = useState<Partial<DateRange>>({});
  const [hover, setHover] = useState<string | null>(null);
  const [month, setMonth] = useState(value.to || value.from || today);
  const has = !!(value.from || value.to);

  const openPanel = () => {
    setDraft({ from: value.from, to: value.to });
    setMonth(value.to || value.from || today);
    pop.setOpen(true);
  };
  const apply = (r: DateRange | null) => { onChange(r); pop.close(); };
  const pick = (d: string) => {
    if (!draft.from || draft.to) return setDraft({ from: d, to: undefined });
    const [a, b] = d < draft.from ? [d, draft.from] : [draft.from, d];
    setDraft({ from: a, to: b });
    apply({ from: a, to: b });
  };
  const picking = !!draft.from && !draft.to;
  const shownTo = picking ? hover ?? undefined : draft.to;
  const activePreset = list.find((p) => p.from === draft.from && p.to === draft.to)?.label;

  return (
    <div className={cn("relative inline-flex", className)}>
      <button ref={pop.triggerRef} type="button" aria-haspopup="dialog" aria-expanded={pop.open} aria-label={`Date: ${rangeLabel(value, list, placeholder)}`}
        onClick={() => (pop.open ? pop.close(false) : openPanel())}
        className={cn(triggerClass({ size, active: has }), "w-full", has && "pr-9")}>
        <CalendarDays className={cn("size-4 shrink-0", has ? "text-navy" : "text-muted")} />
        <span className="flex-1 truncate">{rangeLabel(value, list, placeholder)}</span>
        {!has && <ChevronRight className={cn("size-4 shrink-0 text-muted transition-transform", pop.open ? "-rotate-90" : "rotate-90")} />}
      </button>
      {has && (
        <button type="button" onClick={() => onChange(null)} aria-label="Clear dates" className="absolute right-1.5 top-1/2 -translate-y-1/2 grid place-items-center size-7 rounded-md text-muted hover:text-ink hover:bg-cream">
          <X className="size-4" />
        </button>
      )}
      {pop.open && (
        <PopoverPanel panelRef={pop.panelRef} style={pop.style} role="dialog" aria-label="Choose dates" className="flex flex-col sm:flex-row">
          <div className="flex sm:flex-col gap-1 p-2 sm:p-3 sm:w-40 sm:shrink-0 min-w-0 overflow-x-auto no-scrollbar border-b sm:border-b-0 sm:border-r border-line bg-cream/50">
            {list.map((p) => (
              <button key={p.label} type="button" onClick={() => apply({ from: p.from, to: p.to })}
                className={cn("shrink-0 h-8 px-2.5 rounded-lg text-sm text-left whitespace-nowrap transition", activePreset === p.label ? "bg-navy text-white font-medium" : "hover:bg-white text-ink")}>
                {p.label}
              </button>
            ))}
          </div>
          <div className="p-3">
            <Calendar month={month} onMonth={setMonth} today={today} min={min} max={max} from={draft.from} to={shownTo} onHover={picking ? setHover : undefined} onPick={pick} />
            <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-line text-xs">
              <p className="text-muted" aria-live="polite">{picking ? "Now pick the end date" : draft.from ? rangeLabel(draft, [], "") : "Pick a start date"}</p>
              {(draft.from || has) && (
                <button type="button" onClick={() => apply(null)} className="h-7 px-2 rounded-md text-muted hover:bg-cream hover:text-ink">Clear</button>
              )}
            </div>
          </div>
        </PopoverPanel>
      )}
    </div>
  );
}
