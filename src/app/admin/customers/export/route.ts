import { requireAdmin } from "@/lib/auth";
import { customerRows } from "@/lib/admin-customers";
import { istYmd } from "@/lib/admin-data";

export async function GET(req: Request) {
  await requireAdmin();
  const { rows } = await customerRows(Object.fromEntries(new URL(req.url).searchParams));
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
