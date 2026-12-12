import { hasRecentStepUp, requireAdmin } from "@/lib/auth";
import { hitLimit, tryAgainIn } from "@/lib/limits";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { istDayStart, istYmd } from "@/lib/dates";
import { byRate, stateCode } from "@/lib/gst";
import { readDocument } from "@/lib/invoices";

/**
 * GST register for one month (D-082): every tax invoice and credit note issued in it (India time), one row per
 * document per GST rate, for the accountant's GSTR-1 / GSTR-3B. Credit notes are negative, so columns add up
 * to the month's net. No customer names: B2C returns don't need them.
 */
export async function GET(req: Request) {
  const me = await requireAdmin();
  if (!(await hasRecentStepUp())) return new Response("Enter your authenticator code first: use the Download button in the admin.", { status: 403 });
  const limit = await hitLimit("export", me.id); // D-069
  if (!limit.ok) return new Response(`Too many exports in the last hour. ${tryAgainIn(limit)}`, { status: 429 });
  const month = new URL(req.url).searchParams.get("month") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return new Response("Pick a month, e.g. ?month=2026-12", { status: 400 });
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const docs = await db.invoice.findMany({
    where: { issuedAt: { gte: istDayStart(`${month}-01`), lt: istDayStart(`${next}-01`) } },
    orderBy: [{ kind: "desc" }, { fy: "asc" }, { seq: "asc" }], // invoices first, each series in number order
  });
  await audit({ action: "export.gst", entity: "export", summary: `Downloaded the GST register for ${month} (${docs.length} documents)`, after: { month, count: docs.length } });

  const rupees = (p: number) => (p / 100).toFixed(2);
  const header = ["Type", "Number", "Date", "Order", "Against invoice", "Place of supply", "State code", "Supply", "GST rate %", "Taxable value", "CGST", "SGST", "IGST", "Total"];
  const rows = docs.flatMap((d) => {
    const doc = readDocument(d);
    const sign = d.kind === "credit_note" ? -1 : 1;
    return byRate(doc.lines).map((r) => [
      d.kind === "credit_note" ? "Credit note" : "Invoice",
      d.number,
      istYmd(d.issuedAt),
      doc.order.number,
      doc.against?.number ?? "",
      doc.buyer.state,
      stateCode(doc.buyer.state) ?? "",
      doc.intra ? "Intra-state" : "Inter-state",
      r.rate,
      rupees(sign * r.taxable), rupees(sign * r.cgst), rupees(sign * r.sgst), rupees(sign * r.igst),
      rupees(sign * (r.taxable + r.cgst + r.sgst + r.igst)),
    ]);
  });
  const csv = [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  return new Response("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="gst-register-${month}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

function cell(v: string | number) {
  let s = String(v);
  if (/^[=+@]/.test(s) || /^-(?!\d)/.test(s)) s = "'" + s; // spreadsheet formula injection (negative numbers are fine)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
