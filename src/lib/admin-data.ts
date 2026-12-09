import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { ORDER_STATUSES } from "./utils";

/** Distinct attribute values for the product form's autocomplete. */
export async function attributeSuggestions() {
  const rows = await db.product.findMany({ select: { color: true, material: true, capacity: true } });
  const uniq = (k: "color" | "material" | "capacity") =>
    [...new Set(rows.map((r) => r[k]).filter(Boolean) as string[])].sort();
  return { colors: uniq("color"), materials: uniq("material"), capacities: uniq("capacity") };
}

/** The shop runs on India time: day boundaries are midnight IST. */
const IST = "+05:30";
export const istDayStart = (ymd: string) => new Date(`${ymd}T00:00:00${IST}`);
export const istYmd = (d: Date) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
const isYmd = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export type OrderFilters = { q?: string; status?: string; from?: string; to?: string; pay?: string };

/** One `where` for the orders list and its CSV export, so both always match. */
export function orderWhere({ q, status, from, to, pay }: OrderFilters): Prisma.OrderWhereInput {
  const where: Prisma.OrderWhereInput = {};
  if (status === "OPEN") where.status = { in: ["PAID", "SHIPPED"] };
  else if (status && ORDER_STATUSES.includes(status)) where.status = status;
  if (pay && ["UPI", "CARD", "NETBANKING", "COD"].includes(pay)) where.paymentMethod = pay;
  if (isYmd(from) || isYmd(to)) {
    where.createdAt = {
      ...(isYmd(from) ? { gte: istDayStart(from!) } : {}),
      ...(isYmd(to) ? { lt: new Date(istDayStart(to!).getTime() + 86_400_000) } : {}),
    };
  }
  const term = q?.trim();
  if (term) {
    const digits = term.replace(/\D/g, "").slice(-10);
    where.OR = [
      { number: { contains: term, mode: "insensitive" } },
      { shipName: { contains: term, mode: "insensitive" } },
      { user: { name: { contains: term, mode: "insensitive" } } },
      ...(digits.length >= 4 ? [{ shipPhone: { contains: digits } }, { user: { phone: { contains: digits } } }] : []),
    ];
  }
  return where;
}

type SP = Record<string, string | undefined>;

/** Page, page size and sort for admin tables, read from the URL. `sorts` whitelists sortable columns. */
export function listParams<S extends string>(sp: SP, sorts: readonly S[], fallback: S, fallbackDir: "asc" | "desc" = "desc") {
  const size = [25, 50, 100].includes(Number(sp.size)) ? Number(sp.size) : 25;
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const sort = (sorts as readonly string[]).includes(sp.sort ?? "") ? (sp.sort as S) : fallback;
  const dir: "asc" | "desc" = sp.dir === "asc" ? "asc" : sp.dir === "desc" ? "desc" : sort === fallback ? fallbackDir : "desc";
  return { page, size, skip: (page - 1) * size, sort, dir };
}

export const todayIST = () => istYmd(new Date());
