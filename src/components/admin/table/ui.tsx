import { cn } from "@/lib/utils";

/** Title row for every admin page: title, optional description, actions on the right. */
export function PageHeader({ title, description, actions, back }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; back?: React.ReactNode }) {
  return (
    <div className="mb-5 space-y-2">
      {back}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl md:text-[28px] font-bold leading-tight">{title}</h1>
          {description && <p className="text-sm text-muted mt-1">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** White card that holds a toolbar + table + pagination. */
export function TableCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-2xl border border-line bg-white overflow-hidden", className)}>{children}</div>;
}

/**
 * Horizontally scrollable table wrapper (phones scroll sideways instead of squashing columns).
 * `relative` is needed: `.sr-only` header labels are `position: absolute`, and an overflow box only clips
 * absolute children if it is positioned; without it they stretched the whole page sideways (issue #8).
 */
export function Table({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="relative overflow-x-auto">
      <table className={cn("admin-table w-full text-sm", className)}>{children}</table>
    </div>
  );
}

export function EmptyRow({ cols, children }: { cols: number; children: React.ReactNode }) {
  return (
    <tr>
      <td colSpan={cols} className="!py-12 text-center text-muted">{children}</td>
    </tr>
  );
}

export function Pill({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "good" | "warn" | "bad" | "gold" | "navy" }) {
  const tones = {
    neutral: "bg-sand text-ink",
    good: "bg-success/15 text-success",
    warn: "bg-accent/25 text-gold-ink",
    bad: "bg-red-100 text-red-800",
    gold: "bg-accent/20 text-gold-ink",
    navy: "bg-navy/10 text-navy",
  };
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2 h-6 text-[11px] font-semibold whitespace-nowrap", tones[tone])}>{children}</span>;
}

export function StatCard({ label, value, sub, href, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; href?: string; tone?: "alert" }) {
  const body = (
    <>
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="text-2xl font-semibold mt-1.5 tabular-nums leading-none">{value}</p>
      {sub && <div className="text-xs text-muted mt-2">{sub}</div>}
    </>
  );
  const cls = cn("rounded-2xl border bg-white p-4 block", tone === "alert" ? "border-accent bg-accent/10" : "border-line", href && "hover:border-navy transition");
  return href ? <a href={href} className={cls}>{body}</a> : <div className={cls}>{body}</div>;
}
