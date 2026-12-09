import { formatINR } from "@/lib/money";

export type DayPoint = { day: string; label: string; revenue: number; orders: number };

/**
 * Single-series daily bars in the data blue; the best day is gold and named in a caption below.
 * Hover/focus a bar for its tooltip.
 * Pure CSS hover, so it stays a server component. A table view sits underneath in the page.
 */
export function RevenueChart({ data, metric = "revenue", height = "h-44" }: { data: DayPoint[]; metric?: "revenue" | "orders"; height?: string }) {
  const val = (d: DayPoint) => (metric === "revenue" ? d.revenue : d.orders);
  const fmt = (v: number) => (metric === "revenue" ? compactINR(v) : String(v));
  const max = Math.max(...data.map(val), metric === "revenue" ? 1 : 4);
  const step = metric === "orders" ? Math.max(1, niceStep(max)) : niceStep(max);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const labelEvery = Math.ceil(data.length / 7);
  const best = data.reduce<DayPoint | null>((b, d) => (val(d) > 0 && (!b || val(d) > val(b)) ? d : b), null);

  return (
    <div className="flex gap-2" role="img" aria-label={`${metric === "revenue" ? "Revenue" : "Orders"} per period, ${data.length} bars, highest ${metric === "revenue" ? formatINR(max) : max}`}>
      <div className={`relative w-12 shrink-0 ${height} text-[10px] text-muted tabular-nums`}>
        {ticks.map((t) => (
          <span key={t} className="absolute right-0" style={{ bottom: `${(t / top) * 100}%`, transform: "translateY(50%)" }}>
            {fmt(t)}
          </span>
        ))}
      </div>
      <div className="flex-1 min-w-0">
        <div className={`relative ${height}`}>
          {ticks.map((t) => (
            <div key={t} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(t / top) * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {data.map((d) => (
              <div key={d.day} tabIndex={0} className="group relative flex-1 h-full flex items-end outline-none">
                <div
                  className={`w-full rounded-t-[4px] min-h-0 transition-opacity group-hover:opacity-75 group-focus:opacity-75 ${d === best ? "bg-accent-dark" : "bg-data"}`}
                  style={{ height: `${(val(d) / top) * 100}%` }}
                />
                <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1 hidden group-hover:block group-focus:block z-10 whitespace-nowrap rounded-lg bg-ink text-cream text-xs px-2.5 py-1.5 shadow-lg">
                  <p className="font-semibold">{d.label}</p>
                  <p className="tabular-nums">{formatINR(d.revenue)} · {d.orders} paid {d.orders === 1 ? "order" : "orders"}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="flex gap-[2px] mt-1.5 text-[10px] text-muted">
          {data.map((d, i) => (
            <span key={d.day} className="flex-1 text-center whitespace-nowrap overflow-visible">
              {i % labelEvery === 0 ? d.label.replace(/ \d{4}$/, "") : ""}
            </span>
          ))}
        </div>
        {best && (
          <p className="mt-3 flex items-center gap-2 text-xs text-muted">
            <span aria-hidden className="size-2.5 rounded-sm bg-accent-dark" />
            Best day: <span className="font-medium text-ink">{best.label}</span> · <span className="tabular-nums">{metric === "revenue" ? formatINR(best.revenue) : `${best.orders} ${best.orders === 1 ? "order" : "orders"}`}</span>
          </p>
        )}
      </div>
    </div>
  );
}

function niceStep(max: number) {
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
}

/** ₹12.5k / ₹1.2L style axis labels (input in paise). */
export function compactINR(paise: number) {
  const r = paise / 100;
  if (r >= 1e5) return `₹${+(r / 1e5).toFixed(1)}L`;
  if (r >= 1e3) return `₹${+(r / 1e3).toFixed(1)}k`;
  return `₹${Math.round(r)}`;
}
