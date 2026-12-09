import "server-only";
import { db } from "./db";
import { REVENUE_STATUSES } from "./utils";

export type CustomerFilters = { q?: string; segment?: string; city?: string };

/** Customers with their paid-order totals. Computed in memory: fine for a few thousand customers. */
export async function customerRows({ q, segment, city }: CustomerFilters) {
  const term = q?.trim();
  const digits = term?.replace(/\D/g, "") ?? "";
  const users = await db.user.findMany({
    where: {
      role: "CUSTOMER",
      ...(term ? { OR: [{ name: { contains: term, mode: "insensitive" } }, ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : [])] } : {}),
    },
    include: {
      orders: { select: { total: true, status: true, createdAt: true, shipCity: true }, orderBy: { createdAt: "desc" } },
      addresses: { take: 1, select: { city: true } },
      _count: { select: { reviews: true } },
    },
  });
  const rows = users.map((u) => {
    const paid = u.orders.filter((o) => REVENUE_STATUSES.includes(o.status));
    const spent = paid.reduce((s, o) => s + o.total, 0);
    return {
      id: u.id,
      name: u.name,
      phone: u.phone,
      joined: u.createdAt,
      city: u.addresses[0]?.city ?? u.orders[0]?.shipCity ?? null,
      orders: paid.length,
      allOrders: u.orders.length,
      spent,
      avg: paid.length ? Math.round(spent / paid.length) : 0,
      lastOrder: u.orders[0]?.createdAt ?? null,
      reviews: u._count.reviews,
    };
  });
  const cities = [...new Set(rows.map((r) => r.city).filter(Boolean) as string[])].sort();
  const filtered = rows.filter((r) =>
    (!city || r.city === city) &&
    (segment === "buyers" ? r.orders > 0 : segment === "repeat" ? r.orders >= 2 : segment === "none" ? r.orders === 0 : true),
  );
  return { rows: filtered, cities, all: rows };
}
