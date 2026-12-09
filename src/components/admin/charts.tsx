import Link from "next/link";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";

export type BarRow = { key: string; label: string; value: number; sub?: string; href?: string };

/**
 * Ranked list with a thin single-hue bar per row (share of the largest row).
 * `money` formats values as ₹; otherwise as counts.
 */
export function BarList({ rows, money, empty = "Nothing yet." }: { rows: BarRow[]; money?: boolean; empty?: string }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  if (!rows.length) return <p className="text-sm text-muted py-6 text-center">{empty}</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} className="text-sm">
          <div className="flex items-baseline gap-3">
            {r.href ? <Link href={r.href} className="flex-1 min-w-0 truncate hover:underline">{r.label}</Link> : <span className="flex-1 min-w-0 truncate">{r.label}</span>}
            {r.sub && <span className="text-xs text-muted tabular-nums shrink-0">{r.sub}</span>}
            <span className="font-semibold tabular-nums shrink-0 min-w-16 text-right">{money ? formatINR(r.value) : r.value}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-sand overflow-hidden">
            <div className="h-full rounded-full bg-navy" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export type FunnelStage = { label: string; count: number; href: string; hint?: string };

/**
 * Order pipeline: how many of the period's orders reached each stage.
 * Bars are widths relative to "Placed", one hue getting lighter as the funnel narrows, labelled with count and %.
 */
export function OrderFunnel({ stages, dropped }: { stages: FunnelStage[]; dropped: FunnelStage[] }) {
  const base = Math.max(stages[0]?.count ?? 0, 1);
  const shades = ["bg-navy", "bg-navy/80", "bg-navy/65", "bg-navy/50"];
  return (
    <div className="space-y-4">
      <ol className="space-y-2.5">
        {stages.map((s, i) => {
          const pct = Math.round((s.count / base) * 100);
          return (
            <li key={s.label}>
              <Link href={s.href} className="group block">
                <div className="flex items-baseline justify-between text-sm mb-1">
                  <span className="font-medium group-hover:underline">{s.label}</span>
                  <span className="tabular-nums"><span className="font-semibold">{s.count}</span> <span className="text-xs text-muted">{i === 0 ? "" : `· ${pct}%`}</span></span>
                </div>
                <div className="h-7 rounded-md bg-sand overflow-hidden">
                  <div className={cn("h-full rounded-md transition-all", shades[i] ?? "bg-navy/40")} style={{ width: `${Math.max(s.count ? 2 : 0, (s.count / base) * 100)}%` }} />
                </div>
                {s.hint && <p className="text-[11px] text-muted mt-0.5">{s.hint}</p>}
              </Link>
            </li>
          );
        })}
      </ol>
      <div className="grid grid-cols-3 gap-2 pt-3 border-t border-line">
        {dropped.map((d) => (
          <Link key={d.label} href={d.href} className="rounded-lg bg-cream px-2.5 py-2 hover:bg-sand">
            <p className="text-[11px] text-muted leading-tight">{d.label}</p>
            <p className="text-lg font-semibold tabular-nums">{d.count}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

/** Card with a title row (title left, extra right) for dashboard panels. */
export function Panel({ title, extra, children, className, flush }: { title: string; extra?: React.ReactNode; children: React.ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cn("rounded-2xl border border-line bg-white min-w-0", flush ? "overflow-hidden" : "p-4 md:p-5", className)}>
      <div className={cn("flex items-center justify-between gap-3", flush ? "px-4 md:px-5 py-4" : "mb-4")}>
        <h2 className="font-semibold">{title}</h2>
        {extra}
      </div>
      {children}
    </section>
  );
}
