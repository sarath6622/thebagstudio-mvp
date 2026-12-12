import { hasRecentStepUp, requireAdmin } from "@/lib/auth";
import { hitLimit, tryAgainIn } from "@/lib/limits";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { orderWhere, istYmd } from "@/lib/admin-data";
import { ORDER_STATUS_LABEL } from "@/lib/utils";

/** CSV of the orders currently filtered on /admin/orders (opens in Excel / Google Sheets). */
export async function GET(req: Request) {
  const me = await requireAdmin();
  // Customer data leaving the store: the authenticator code must have been entered in the last 5 minutes (D-060).
  if (!(await hasRecentStepUp())) return new Response("Enter your authenticator code first: use the Export button in the admin.", { status: 403 });
  const limit = await hitLimit("export", me.id); // D-069
  if (!limit.ok) return new Response(`Too many exports in the last hour. ${tryAgainIn(limit)}`, { status: 429 });
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const orders = await db.order.findMany({
    where: sp.ids ? { id: { in: sp.ids.split(",").slice(0, 1000) } } : orderWhere(sp),
    include: { items: true, user: true },
    orderBy: { createdAt: "desc" },
    take: 10_000,
  });
  const filters = Object.entries(Object.fromEntries(new URL(req.url).searchParams)).filter(([k, v]) => v && k !== "ids");
  const filterText = filters.length ? ` (filters: ${filters.map(([k, v]) => `${k}=${v}`).join(", ")})` : "";
  await audit({
    action: "export.orders", entity: "export",
    summary: `Downloaded ${orders.length} orders as CSV, with customer names, phones and addresses${sp.ids ? " (selected rows)" : filterText}`,
    after: { count: orders.length, filters: Object.fromEntries(filters), ids: sp.ids ? sp.ids.split(",").length : undefined },
  });
  const rupees = (p: number) => (p / 100).toFixed(2);
  const header = [
    "Order", "Date", "Time", "Status", "Customer", "Customer phone", "Items", "Quantity",
    "Subtotal", "Delivery", "Total", "Payment", "Payment ref", "Ship to", "Ship phone",
    "Address", "City", "State", "PIN", "Courier", "Tracking",
  ];
  const rows = orders.map((o) => [
    o.number,
    istYmd(o.createdAt),
    o.createdAt.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }),
    ORDER_STATUS_LABEL[o.status] ?? o.status,
    o.user.name ?? "",
    o.user.phone,
    o.items.map((i) => `${i.quantity}x ${i.name}`).join("; "),
    o.items.reduce((n, i) => n + i.quantity, 0),
    rupees(o.subtotal), rupees(o.shipping), rupees(o.total),
    o.paymentMethod ?? "", o.paymentRef ?? "",
    o.shipName, o.shipPhone,
    [o.shipLine1, o.shipLine2].filter(Boolean).join(", "),
    o.shipCity, o.shipState, o.shipPincode,
    o.courier ?? "", o.trackingNumber ?? "",
  ]);
  const csv = [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  // BOM so Excel reads ₹ / Malayalam names as UTF-8.
  return new Response("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="orders-${istYmd(new Date())}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

function cell(v: string | number) {
  let s = String(v);
  if (/^[=+\-@]/.test(s) && !/^\+\d+$/.test(s)) s = "'" + s; // stop spreadsheet formula injection from customer-typed text
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
