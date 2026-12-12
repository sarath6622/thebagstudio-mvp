import "server-only";
import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { getUser } from "./auth";
import { readVisitorId } from "./visitor";
import { REVENUE_STATUSES } from "./utils";
import { BOUGHT_WEIGHT, VIEW_WEIGHT_CAP, buildAffinity, type Affinity, type Signal } from "./recommend";

/**
 * A shopper's own history (D-081): recent searches (from the search log), recently viewed products
 * (ProductView) and the taste profile used for gentle personal ranking.
 *
 * Whose rows: a guest sees what this device did while signed out (visitor cookie, userId null); a signed-in
 * customer also sees what they did on other devices (userId). So after someone signs out on a shared phone,
 * the next guest doesn't see their history. Nothing here is cached or shown to anyone else; admins only see
 * search counts (D-080). History older than HISTORY_DAYS is ignored, and deleted by the daily cron.
 */

export const HISTORY_DAYS = 90;
const since = () => new Date(Date.now() - HISTORY_DAYS * 86_400_000);

export type Owner = { userId: string | null; visitorId: string | null };

export async function historyOwner(): Promise<Owner> {
  const [user, visitorId] = await Promise.all([getUser(), readVisitorId()]);
  return { userId: user?.id ?? null, visitorId };
}

/** Where-clause for an owner's rows (works for SearchEvent and ProductView), or null when there are none. */
function whose(o: Owner): { OR: { userId: string | null; visitorId?: string }[] } | null {
  const or: { userId: string | null; visitorId?: string }[] = [];
  if (o.userId) or.push({ userId: o.userId });
  if (o.visitorId) or.push({ visitorId: o.visitorId, userId: null });
  return or.length ? { OR: or } : null;
}

// ── Recording ─────────────────────────────────────────────────────────────────

/** A product page was shown (sent by the browser, so link prefetches don't count). */
export async function recordView(slug: string, visitorId: string, userId: string | null) {
  const product = await db.product.findUnique({ where: { slug }, select: { id: true, active: true } });
  if (!product?.active) return;
  await db.productView.upsert({
    where: { visitorId_productId: { visitorId, productId: product.id } },
    create: { visitorId, userId, productId: product.id },
    update: { views: { increment: 1 }, lastViewedAt: new Date(), ...(userId ? { userId } : {}) },
  });
}

// ── Reading ───────────────────────────────────────────────────────────────────

/** The owner's latest distinct searches, newest first. */
export async function recentSearches(o: Owner, n = 5): Promise<string[]> {
  const w = whose(o);
  if (!w) return [];
  const rows = await db.searchEvent.findMany({
    where: { ...w, createdAt: { gte: since() } },
    orderBy: { createdAt: "desc" },
    take: 60,
    select: { query: true },
  });
  return [...new Set(rows.map((r) => r.query))].slice(0, n);
}

const cardInclude = { images: { orderBy: { sortOrder: "asc" }, take: 1 } } satisfies Prisma.ProductInclude;

/** Products the owner opened, most recent first (active ones only). */
export async function recentlyViewed(o: Owner, n = 8, exceptProductId?: string) {
  const w = whose(o);
  if (!w) return [];
  const rows = await db.productView.findMany({
    where: { ...w, lastViewedAt: { gte: since() }, product: { active: true }, ...(exceptProductId ? { NOT: { productId: exceptProductId } } : {}) },
    orderBy: { lastViewedAt: "desc" },
    take: n * 2, // a signed-in customer can have the same product from two devices
    include: { product: { include: cardInclude } },
  });
  const seen = new Set<string>();
  return rows.filter((r) => !seen.has(r.productId) && seen.add(r.productId)).slice(0, n).map((r) => r.product);
}

/** Taste profile for personal ranking: categories and colours of viewed (and, signed in, bought) products. */
export async function getAffinity(o: Owner): Promise<Affinity | null> {
  const w = whose(o);
  if (!w) return null;
  const [views, bought] = await Promise.all([
    db.productView.findMany({
      where: { ...w, lastViewedAt: { gte: since() } },
      orderBy: { lastViewedAt: "desc" },
      take: 100,
      select: { views: true, product: { select: { categoryId: true, color: true } } },
    }),
    o.userId
      ? db.orderItem.findMany({
          where: { order: { userId: o.userId, status: { in: REVENUE_STATUSES }, createdAt: { gte: new Date(Date.now() - 365 * 86_400_000) } } },
          take: 50,
          select: { product: { select: { categoryId: true, color: true } } },
        })
      : [],
  ]);
  const signals: Signal[] = [
    ...views.map((v) => ({ ...v.product, weight: Math.min(v.views, VIEW_WEIGHT_CAP) })),
    ...bought.map((b) => ({ ...b.product, weight: BOUGHT_WEIGHT })),
  ];
  return buildAffinity(signals);
}

/** How much history the owner has (account page). */
export async function historyCounts(o: Owner) {
  const w = whose(o);
  if (!w) return { searches: 0, viewed: 0 };
  const [searches, viewed] = await Promise.all([
    db.searchEvent.groupBy({ by: ["query"], where: { ...w, createdAt: { gte: since() } } }).then((r) => r.length),
    db.productView.groupBy({ by: ["productId"], where: { ...w, lastViewedAt: { gte: since() } } }).then((r) => r.length),
  ]);
  return { searches, viewed };
}

// ── Clearing ──────────────────────────────────────────────────────────────────

/**
 * Forget the owner's searches (one, or all). The rows stay in the search log for the shop's counts, but
 * lose every link to the person: no user, and a fresh random visitor id that no cookie has.
 */
export async function forgetSearches(o: Owner, query?: string) {
  const w = whose(o);
  if (!w) return 0;
  const res = await db.searchEvent.updateMany({
    where: { ...w, ...(query ? { query } : {}) },
    data: { userId: null, visitorId: `forgotten-${randomBytes(12).toString("base64url")}` },
  });
  return res.count;
}

/** Delete the owner's recently viewed products. */
export async function clearViews(o: Owner) {
  const w = whose(o);
  if (!w) return 0;
  return (await db.productView.deleteMany({ where: w })).count;
}

/** Daily cron: views not repeated for 90 days are deleted. */
export async function pruneProductViews() {
  return (await db.productView.deleteMany({ where: { lastViewedAt: { lt: since() } } })).count;
}
