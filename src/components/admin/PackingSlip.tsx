import { formatINR } from "@/lib/money";
import { ORDER_STATUS_LABEL } from "@/lib/utils";

type Order = {
  number: string; createdAt: Date; status: string; paymentMethod: string | null; courier: string | null; trackingNumber: string | null;
  shipName: string; shipPhone: string; shipLine1: string; shipLine2: string | null; shipCity: string; shipState: string; shipPincode: string;
  subtotal: number; shipping: number; total: number;
  items: { id: string; name: string; quantity: number; price: number }[];
};

/**
 * One printable packing slip (what's in the parcel, with a tick box per item). Not a tax invoice: that is
 * issued when the order ships (TaxDocumentSheet, D-082). Each sheet starts on a new printed page.
 */
export function PackingSlip({ order }: { order: Order }) {
  const date = order.createdAt.toLocaleDateString("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" });
  return (
    <article className="invoice bg-white text-ink rounded-2xl border border-line p-6 md:p-8 print:border-0 print:rounded-none print:p-0 text-sm break-after-page">
      <header className="flex items-start justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="font-display text-xl font-bold tracking-wide">THE BAG STUDIO</p>
          <p className="text-muted text-xs">Bags &amp; bottles · Kerala</p>
        </div>
        <div className="text-right">
          <p className="font-semibold">Packing slip</p>
          <p className="text-xs text-muted">{order.number}</p>
          <p className="text-xs text-muted">{date}</p>
        </div>
      </header>
      <div className="grid grid-cols-2 gap-4 py-4 border-b border-line">
        <div>
          <p className="text-xs uppercase tracking-wider text-muted mb-1">Ship to</p>
          <p className="font-semibold">{order.shipName}</p>
          <p>{order.shipLine1}{order.shipLine2 ? `, ${order.shipLine2}` : ""}</p>
          <p>{order.shipCity}, {order.shipState} {order.shipPincode}</p>
          <p>Phone: {order.shipPhone}</p>
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-wider text-muted mb-1">Payment</p>
          <p>{order.paymentMethod === "COD" ? `Cash on delivery · collect ${formatINR(order.total)}` : (order.paymentMethod ?? "Not paid")}</p>
          <p className="text-xs text-muted">{ORDER_STATUS_LABEL[order.status]}</p>
          {order.trackingNumber && <p className="text-xs mt-1">{[order.courier, order.trackingNumber].filter(Boolean).join(" · ")}</p>}
        </div>
      </div>
      <table className="w-full mt-4">
        <thead>
          <tr className="text-left text-xs text-muted border-b border-line">
            <th className="py-2 font-medium w-8">✓</th>
            <th className="py-2 font-medium">Item</th>
            <th className="py-2 font-medium text-center w-12">Qty</th>
            <th className="py-2 font-medium text-right w-24">Price</th>
            <th className="py-2 font-medium text-right w-24">Amount</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((i) => (
            <tr key={i.id} className="border-b border-line align-top">
              <td className="py-2"><span className="inline-block size-3.5 border border-ink/40 rounded-sm" /></td>
              <td className="py-2 pr-2">{i.name}</td>
              <td className="py-2 text-center tabular-nums">{i.quantity}</td>
              <td className="py-2 text-right tabular-nums">{formatINR(i.price)}</td>
              <td className="py-2 text-right tabular-nums">{formatINR(i.price * i.quantity)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="tabular-nums">
          <tr><td colSpan={4} className="pt-3 text-right text-muted">Subtotal</td><td className="pt-3 text-right">{formatINR(order.subtotal)}</td></tr>
          <tr><td colSpan={4} className="text-right text-muted">Delivery</td><td className="text-right">{order.shipping ? formatINR(order.shipping) : "Free"}</td></tr>
          <tr className="font-semibold text-base"><td colSpan={4} className="pt-1 text-right">Total</td><td className="pt-1 text-right">{formatINR(order.total)}</td></tr>
        </tfoot>
      </table>
      <p className="mt-8 text-xs text-muted text-center">Thank you for shopping with The Bag Studio.</p>
    </article>
  );
}
