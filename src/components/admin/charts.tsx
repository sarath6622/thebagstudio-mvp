import Link from "next/link";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";

export type RankRow = { key: string; label: string; value: number; sub?: string; href?: string };

/**
 * Top-N list without bars (D-040): optional rank badge, name with a muted sub-line, value with its share of `total`.
 * Only rank 1 gets the gold highlight; the rest stay neutral. Use `ranked={false}` for a split of a whole (payment methods).
 */
export function RankList({ rows, total, ranked = true, empty = "Nothing yet." }: { rows: RankRow[]; total: number; ranked?: boolean; empty?: string }) {
  if (!rows.length) return <p className="text-sm text-muted py-6 text-center">{empty}</p>;
  return (
    <ol className="divide-y divide-line -my-2.5">
      {rows.map((r, i) => {
        const share = total > 0 ? (r.value / total) * 100 : 0;
        return (
          <li key={r.key} className="py-2.5 flex items-center gap-3 text-sm">
            {ranked && (
              <span className={cn("grid place-items-center size-7 rounded-full shrink-0 text-xs font-semibold tabular-nums", i === 0 ? "bg-accent/20 text-gold-ink" : "bg-cream text-muted")} aria-label={`Rank ${i + 1}`}>
                {i + 1}
              </span>
            )}
            <div className="flex-1 min-w-0">
              {r.href ? <Link href={r.href} className="block truncate font-medium hover:underline">{r.label}</Link> : <p className="truncate font-medium">{r.label}</p>}
              {r.sub && <p className="text-xs text-muted tabular-nums">{r.sub}</p>}
            </div>
            <div className="text-right shrink-0">
              <p className="font-semibold tabular-nums">{formatINR(r.value)}</p>
              <p className="text-xs text-muted tabular-nums">{share > 0 && share < 1 ? "<1" : Math.round(share)}% of sales</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export type FunnelStage = { label: string; count: number; href: string; hint?: string; dot?: string };

/**
 * Order pipeline: how many of the period's orders reached each stage.
 * Bars are widths relative to "Placed", in the data hue; the last stage (delivered = done) is green.
 * Dropped tiles stay neutral and carry a small status dot (`dot` = bg-* class): amber to follow up, red failed.
 */
export function OrderFunnel({ stages, dropped }: { stages: FunnelStage[]; dropped: FunnelStage[] }) {
  const base = Math.max(stages[0]?.count ?? 0, 1);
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
                  <div className={cn("h-full rounded-md transition-all", i === stages.length - 1 ? "bg-success" : "bg-data")} style={{ width: `${Math.max(s.count ? 2 : 0, (s.count / base) * 100)}%` }} />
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
            <p className="text-[11px] text-muted leading-tight flex items-start gap-1.5">{d.dot && <span aria-hidden className={cn("size-1.5 mt-1 rounded-full shrink-0", d.dot)} />}{d.label}</p>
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
