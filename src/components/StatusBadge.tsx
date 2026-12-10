import { ORDER_STATUS_LABEL } from "@/lib/utils";

const COLORS: Record<string, string> = {
  PENDING_PAYMENT: "bg-accent/20 text-ink",
  PAYMENT_FAILED: "bg-red-100 text-red-800",
  PAID: "bg-blue-100 text-blue-800",
  SHIPPED: "bg-indigo-100 text-indigo-800",
  DELIVERED: "bg-success/15 text-success",
  CANCELLED: "bg-sand text-muted",
  EXPIRED: "bg-sand text-muted",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 h-6 text-[11px] font-semibold whitespace-nowrap ${COLORS[status] ?? "bg-sand"}`}>
      {ORDER_STATUS_LABEL[status] ?? status}
    </span>
  );
}
