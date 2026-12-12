import { hasRecentStepUp, requireAdmin } from "@/lib/auth";
import { hitLimit, tryAgainIn } from "@/lib/limits";
import { audit } from "@/lib/audit";
import { customerRows } from "@/lib/admin-customers";
import { istYmd } from "@/lib/admin-data";

export async function GET(req: Request) {
  const me = await requireAdmin();
  // Customer data leaving the store: the authenticator code must have been entered in the last 5 minutes (D-060).
  if (!(await hasRecentStepUp())) return new Response("Enter your authenticator code first: use the Export button in the admin.", { status: 403 });
  const limit = await hitLimit("export", me.id); // D-069
  if (!limit.ok) return new Response(`Too many exports in the last hour. ${tryAgainIn(limit)}`, { status: 429 });
  const { rows } = await customerRows(Object.fromEntries(new URL(req.url).searchParams));
  const filters = Object.entries(Object.fromEntries(new URL(req.url).searchParams)).filter(([k, v]) => v && k !== "ids");
  const filterText = filters.length ? ` (filters: ${filters.map(([k, v]) => `${k}=${v}`).join(", ")})` : "";
  await audit({ action: "export.customers", entity: "export", summary: `Downloaded ${rows.length} customers as CSV, with names and phones${filterText}`, after: { count: rows.length, filters: Object.fromEntries(filters) } });
  const header = ["Name", "Phone", "City", "Paid orders", "All orders", "Total spent", "Average order", "Last order", "Joined", "Reviews"];
  const lines = rows.map((r) => [
    r.name ?? "", r.phone, r.city ?? "", r.orders, r.allOrders, (r.spent / 100).toFixed(2), (r.avg / 100).toFixed(2),
    r.lastOrder ? istYmd(r.lastOrder) : "", istYmd(r.joined), r.reviews,
  ]);
  const cell = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@]/.test(s) && !/^\+\d+$/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return new Response("﻿" + [header, ...lines].map((r) => r.map(cell).join(",")).join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="customers-${istYmd(new Date())}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
