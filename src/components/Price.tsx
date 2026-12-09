import { discountPct, formatINR } from "@/lib/money";

export function Price({ price, mrp, large = false, showOff = true }: { price: number; mrp: number; large?: boolean; showOff?: boolean }) {
  const off = discountPct(price, mrp);
  return (
    <div className="flex items-baseline flex-wrap gap-x-2 gap-y-0.5">
      <span className={large ? "font-display text-2xl md:text-3xl font-bold text-navy" : "text-base font-bold text-navy"}>{formatINR(price)}</span>
      {off > 0 && (
        <>
          <span className={`text-muted line-through ${large ? "text-sm" : "text-xs"}`}>{formatINR(mrp)}</span>
          {showOff && <span className={`text-success font-semibold ${large ? "text-sm" : "text-xs"}`}>{off}% off</span>}
        </>
      )}
    </div>
  );
}
