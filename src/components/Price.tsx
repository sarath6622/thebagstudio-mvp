import { discountPct, formatINR } from "@/lib/money";

export function Price({ price, mrp, large = false }: { price: number; mrp: number; large?: boolean }) {
  const off = discountPct(price, mrp);
  return (
    <div className="flex items-baseline flex-wrap gap-x-2 gap-y-0.5">
      <span className={large ? "text-2xl md:text-3xl font-semibold" : "text-base font-semibold"}>{formatINR(price)}</span>
      {off > 0 && (
        <>
          <span className={`text-muted line-through ${large ? "text-sm" : "text-xs"}`}>{formatINR(mrp)}</span>
          <span className={`text-success font-semibold ${large ? "text-sm" : "text-xs"}`}>{off}% off</span>
        </>
      )}
    </div>
  );
}
