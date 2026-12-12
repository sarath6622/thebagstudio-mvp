import { formatINRExact as inr } from "@/lib/money";
import { DOC_TITLE, type TaxDocument } from "@/lib/gst";
import { orTbd } from "@/data/business";

const PAY_LABEL: Record<string, string> = { COD: "Cash on delivery", CARD: "Card", NETBANKING: "Net banking", UPI: "UPI" };
const date = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

/**
 * A tax invoice or credit note as issued (D-082), drawn only from its stored snapshot, so it prints the same
 * forever. Used by the admin and by the customer's own order. Each document starts on a new printed page.
 */
export function TaxDocumentSheet({ doc }: { doc: TaxDocument }) {
  const s = doc.seller;
  const credit = doc.kind === "credit_note";
  const t = doc.totals;
  return (
    <article className="invoice bg-white text-ink rounded-2xl border border-line p-5 md:p-8 print:border-0 print:rounded-none print:p-0 text-sm break-after-page">
      <header className="flex flex-col sm:flex-row items-start justify-between gap-4 border-b border-line pb-4">
        <div className="min-w-0">
          <p className="font-display text-xl font-bold tracking-wide">{s.brand.toUpperCase()}</p>
          <p className="font-medium">{orTbd(s.legalName)}</p>
          <p className="text-xs text-muted">{orTbd(s.address)}</p>
          <p className="text-xs mt-1">GSTIN: <span className="font-medium">{orTbd(s.gstin)}</span> · State: {s.state}{s.stateCode ? ` (${s.stateCode})` : ""}</p>
        </div>
        <div className="sm:text-right shrink-0">
          <p className="font-display text-lg font-bold">{DOC_TITLE[doc.kind]}</p>
          <p className="tabular-nums font-medium">{doc.number}</p>
          <p className="text-xs text-muted">Date: {date(doc.issuedAt)}</p>
          <p className="text-xs text-muted">Order: {doc.order.number}, {date(doc.order.placedAt)}</p>
        </div>
      </header>

      {credit && doc.against && (
        <p className="py-3 border-b border-line text-xs">
          Against tax invoice <span className="font-medium">{doc.against.number}</span> of {date(doc.against.issuedAt)}
          {doc.reason ? <> · Reason: {doc.reason}</> : null}
        </p>
      )}

      <div className="grid sm:grid-cols-2 gap-4 py-4 border-b border-line">
        <div>
          <p className="text-xs uppercase tracking-wider text-muted mb-1">Billed and shipped to</p>
          <p className="font-semibold">{doc.buyer.name}</p>
          {doc.buyer.address.map((l) => <p key={l}>{l}</p>)}
          <p>{doc.buyer.state} · Phone {doc.buyer.phone}</p>
        </div>
        <div className="sm:text-right text-xs space-y-0.5">
          <p><span className="text-muted">Place of supply:</span> {doc.placeOfSupply}</p>
          <p><span className="text-muted">Tax payable on reverse charge:</span> No</p>
          {!credit && <p><span className="text-muted">Payment:</span> {doc.order.paymentMethod ? (PAY_LABEL[doc.order.paymentMethod] ?? doc.order.paymentMethod) : "—"}</p>}
        </div>
      </div>

      <div className="overflow-x-auto -mx-1 px-1">
        <table className="w-full min-w-[34rem] mt-4 tabular-nums">
          <thead>
            <tr className="text-left text-xs text-muted border-b border-line">
              <th className="py-2 font-medium">Item</th>
              <th className="py-2 font-medium">HSN</th>
              <th className="py-2 font-medium text-center">Qty</th>
              <th className="py-2 font-medium text-right">Taxable value</th>
              <th className="py-2 font-medium text-right">GST</th>
              <th className="py-2 font-medium text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {doc.lines.map((l, i) => (
              <tr key={i} className="border-b border-line align-top">
                <td className="py-2 pr-2">
                  {l.name}
                  {l.unitPrice !== null && l.quantity !== null && l.quantity > 1 && <span className="block text-xs text-muted">{inr(l.unitPrice)} each</span>}
                </td>
                <td className="py-2 pr-2">{l.hsn ?? "—"}</td>
                <td className="py-2 text-center">{l.quantity ?? "—"}</td>
                <td className="py-2 text-right">{inr(l.taxable)}</td>
                <td className="py-2 text-right text-xs">
                  {doc.intra ? (
                    <>
                      <span className="block">CGST {l.rate / 2}%: {inr(l.cgst)}</span>
                      <span className="block">SGST {l.rate / 2}%: {inr(l.sgst)}</span>
                    </>
                  ) : (
                    <span className="block">IGST {l.rate}%: {inr(l.igst)}</span>
                  )}
                </td>
                <td className="py-2 text-right">{inr(l.gross)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="mt-4 ml-auto max-w-xs space-y-1 tabular-nums">
        <Row label="Taxable value" value={inr(t.taxable)} />
        {doc.intra ? (
          <>
            <Row label="CGST" value={inr(t.cgst)} />
            <Row label="SGST" value={inr(t.sgst)} />
          </>
        ) : (
          <Row label="IGST" value={inr(t.igst)} />
        )}
        <div className="flex justify-between gap-4 border-t border-line pt-1.5 font-semibold text-base">
          <dt>{credit ? "Credited (incl. GST)" : "Total (incl. GST)"}</dt>
          <dd>{inr(t.total)}</dd>
        </div>
      </dl>

      <footer className="mt-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-xs text-muted">
        <p>Computer-generated {credit ? "credit note" : "invoice"}.{credit ? "" : " Thank you for shopping with The Bag Studio."}</p>
        <p className="sm:text-right">
          For {orTbd(s.legalName)}
          <span className="block mt-4 text-ink">Authorised signatory</span>
        </p>
      </footer>
    </article>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
