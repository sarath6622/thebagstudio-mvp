import "server-only";
import { unstable_cache, updateTag } from "next/cache";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { decodeFromCache, encodeForCache } from "./cache-codec";
import { queryProducts, type Filters } from "./catalog";
import { getSales } from "./search-popularity";
import { REVENUE_STATUSES } from "./utils";
import { rankSimilar, rankTogether, type Affinity, type CoPurchase } from "./recommend";

/**
 * Cached public data for the store pages (plan P4.1, D-078). Without this, every visit ran 4 to 10 queries;
 * now a page reads Next's data cache (on Vercel: shared by every server instance), and Postgres only answers
 * when an entry is new, expired, or cleared by an admin or review change.
 *
 * Rules:
 * - Only public data goes in: product, category and image fields, and a reviewer's first name. Never phones,
 *   user ids, carts, sessions or anything that depends on who is looking (cookies can't be read in here).
 * - Admin changes clear the cache at once (catalogChanged / reviewsChanged, from server actions). Stock and
 *   ratings that change through orders aren't cleared one by one: entries expire after PRODUCTS_TTL. The
 *   product page reads stock live (liveStock), and placing an order always checks stock in the database.
 * - Never call revalidatePath("/", "layout") from a store action: it marks every entry here stale on every
 *   page. Use refresh() to redraw the current page (cache-guard.test.ts enforces this).
 * - Keys include the deployment, so a deploy that changes a query's shape never reads an older shape.
 */

export const CATALOG_TAG = "catalog"; // products, categories, images, ratings
export const REVIEWS_TAG = "reviews"; // reviews, review photos

const PRODUCTS_TTL = 60; // seconds: how stale stock badges ("Out of stock") and ratings on cards can be
const REVIEWS_TTL = 300;
const CATEGORIES_TTL = 3600; // categories only change in the admin, which clears them at once

const DEPLOYMENT = process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || "local";

/** Wraps a query in Next's data cache; dates survive the trip (cache-codec.ts). */
function cached<A extends unknown[], R>(name: string, fn: (...args: A) => Promise<R>, opts: { tags: string[]; revalidate: number }) {
  const inner = unstable_cache(async (...args: A) => encodeForCache(await fn(...args)), ["store", DEPLOYMENT, name], opts);
  return async (...args: A): Promise<R> => {
    try {
      return decodeFromCache(await inner(...args)) as R;
    } catch (e) {
      // Outside a Next request (scripts, tests) there's no cache: just run the query.
      if (e instanceof Error && e.message.includes("incrementalCache missing")) return fn(...args);
      throw e;
    }
  };
}

/** After an admin changes products, categories, images or stock. Server actions only. */
export function catalogChanged() {
  updateTag(CATALOG_TAG);
}

/** After a review is added, edited, hidden or deleted (ratings live on products, so the catalog too). */
export function reviewsChanged() {
  updateTag(REVIEWS_TAG);
  updateTag(CATALOG_TAG);
}

const firstImage = { images: { orderBy: { sortOrder: "asc" }, take: 1 } } satisfies Prisma.ProductInclude;
const reviewer = { select: { name: true } } as const;

export const getStoreCategories = cached(
  "categories",
  () =>
    db.category.findMany({
      where: { parentId: null },
      orderBy: { sortOrder: "asc" },
      include: { children: { orderBy: { sortOrder: "asc" } } },
    }),
  { tags: [CATALOG_TAG], revalidate: CATEGORIES_TTL },
);

export const getHomeProducts = cached(
  "home-products",
  async () => {
    const [featured, newest, sales] = await Promise.all([
      db.product.findMany({ where: { active: true, featured: true }, include: firstImage, take: 8 }),
      db.product.findMany({ where: { active: true }, include: firstImage, orderBy: { createdAt: "desc" }, take: 8 }),
      getSales(),
    ]);
    // Bestsellers = most units sold in paid orders (D-084); topped up with featured products while the shop
    // has too few sales to fill the row.
    const topIds = [...sales].sort((a, b) => b[1] - a[1]).map(([id]) => id).slice(0, 16);
    const sold = topIds.length ? await db.product.findMany({ where: { id: { in: topIds }, active: true }, include: firstImage }) : [];
    // Same order as the "Bestselling" sort: units, then featured, then reviews.
    const ranked = sold
      .sort((a, b) => (sales.get(b.id) ?? 0) - (sales.get(a.id) ?? 0) || Number(b.featured) - Number(a.featured) || b.ratingCount - a.ratingCount || a.id.localeCompare(b.id))
      .slice(0, 8);
    const bestsellers = ranked.length >= 4 ? ranked : [...ranked, ...featured.filter((p) => !ranked.some((r) => r.id === p.id))].slice(0, 8);
    return { featured, newest, bestsellers };
  },
  { tags: [CATALOG_TAG], revalidate: PRODUCTS_TTL },
);

export const getRecentReviewPhotos = cached(
  "home-photos",
  () =>
    db.reviewPhoto.findMany({
      where: { review: { hidden: false, product: { active: true } } },
      select: { id: true, url: true, review: { select: { product: { select: { slug: true } }, user: reviewer } } },
      orderBy: { review: { createdAt: "desc" } },
      take: 8,
    }),
  { tags: [REVIEWS_TAG], revalidate: REVIEWS_TTL },
);

export const getCommunityReviews = cached(
  "community",
  () =>
    db.review.findMany({
      where: { hidden: false, photos: { some: {} }, product: { active: true } },
      select: {
        id: true,
        rating: true,
        body: true,
        photos: { select: { url: true }, take: 1 },
        user: reviewer,
        product: { select: { name: true, slug: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
  { tags: [REVIEWS_TAG], revalidate: REVIEWS_TTL },
);

/** A product page's product, or null. Its `stock` may be up to PRODUCTS_TTL old: show liveStock() instead. */
export const getProductBySlug = cached(
  "product",
  (slug: string) =>
    db.product.findUnique({
      where: { slug },
      include: { images: { orderBy: { sortOrder: "asc" } }, category: { include: { parent: true } } },
    }),
  { tags: [CATALOG_TAG], revalidate: PRODUCTS_TTL },
);

/** Stock straight from the database (one primary-key read): what the customer can add to the cart. */
export async function liveStock(productId: string) {
  return (await db.product.findUnique({ where: { id: productId }, select: { stock: true } }))?.stock ?? 0;
}

/** Live stock of several products in one query (product page rails, whose lists are cached). Missing ids → 0. */
export async function liveStocks(ids: string[]): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  const rows = await db.product.findMany({ where: { id: { in: ids }, active: true }, select: { id: true, stock: true } });
  return new Map(rows.map((r) => [r.id, r.stock]));
}

/**
 * The product page's two rails with live stock (review on PR #7: the lists are cached for up to an hour, so an
 * item could sell out after it was picked). Bought-together drops anything now sold out and keeps 3; similar
 * products keep sold-out items (marked "Out of stock" on their cards) but list in-stock ones first.
 */
export function withLiveStock<T extends { id: string; stock: number }>(stocks: Map<string, number>, related: T[], together: T[]) {
  const live = (p: T) => ({ ...p, stock: stocks.get(p.id) ?? 0 });
  const rel = related.map(live);
  return {
    related: [...rel.filter((p) => p.stock > 0), ...rel.filter((p) => p.stock <= 0)],
    together: together.map(live).filter((p) => p.stock > 0).slice(0, 3),
  };
}

/** A product's visible reviews (filtered by stars / with photos), the star histogram and all review photos. */
export const getProductReviews = cached(
  "product-reviews",
  async (productId: string, stars: number | null, photosOnly: boolean) => {
    const [reviews, histogram, photos] = await Promise.all([
      db.review.findMany({
        where: { productId, hidden: false, ...(stars ? { rating: stars } : {}), ...(photosOnly ? { photos: { some: {} } } : {}) },
        select: { id: true, rating: true, title: true, body: true, verified: true, createdAt: true, user: reviewer, photos: { select: { id: true, url: true } } },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      db.review.groupBy({ by: ["rating"], where: { productId, hidden: false }, _count: { _all: true } }),
      db.reviewPhoto.findMany({
        where: { review: { productId, hidden: false } },
        select: { url: true, review: { select: { rating: true, user: reviewer } } },
        take: 30,
      }),
    ]);
    const counts: Record<number, number> = {};
    for (const h of histogram) counts[h.rating] = h._count._all;
    return { reviews, counts, photos };
  },
  { tags: [REVIEWS_TAG], revalidate: REVIEWS_TTL },
);

/**
 * "Similar products" (D-085): the same kind of product, a similar price (±30%), the same colour or material,
 * in stock first (lib/recommend.ts rankSimilar). Candidates come from the parent category (Bags, Bottles).
 */
export const getRelatedProducts = cached(
  "related",
  async (productId: string, categoryId: string, parentId: string | null) => {
    const base = await db.product.findUnique({ where: { id: productId }, include: { category: { select: { parentId: true } } } });
    if (!base) return [];
    const candidates = await db.product.findMany({
      where: { active: true, NOT: { id: productId }, ...(parentId ? { OR: [{ categoryId }, { category: { parentId } }] } : { categoryId }) },
      include: { ...firstImage, category: { select: { parentId: true } } },
      orderBy: { ratingCount: "desc" },
      take: 80,
    });
    const flat = <T extends { category: { parentId: string | null } }>(p: T) => ({ ...p, parentId: p.category.parentId });
    const byId = new Map(candidates.map((c) => [c.id, c]));
    return rankSimilar(flat(base), candidates.map(flat), 4).map((r) => byId.get(r.id)!);
  },
  { tags: [CATALOG_TAG], revalidate: PRODUCTS_TTL },
);

/**
 * "Frequently bought together" (D-085): products other customers had in the same paid order in the last year,
 * at least MIN_TOGETHER different customers, corrected for products everyone buys (rankTogether). Shared by
 * everyone and only counts, so it's cached; an hour stale is fine for something that changes this slowly.
 * Stock is not filtered here (it changes faster than that): up to 6 are returned and the page keeps the first
 * 3 that are in stock right now (withLiveStock).
 */
export const getBoughtTogether = cached(
  "together",
  async (productId: string) => {
    const since = new Date(Date.now() - 365 * 86_400_000);
    const rows = await db.$queryRaw<CoPurchase[]>`
      WITH paid AS (
        SELECT id, "userId" FROM "Order" WHERE status = ANY(${REVENUE_STATUSES}::text[]) AND "createdAt" >= ${since}
      ), mine AS (
        SELECT DISTINCT oi."orderId" FROM "OrderItem" oi JOIN paid ON paid.id = oi."orderId" WHERE oi."productId" = ${productId}
      ), pairs AS (
        SELECT oi."productId" AS id, COUNT(DISTINCT paid."userId")::int AS together
        FROM "OrderItem" oi JOIN mine ON mine."orderId" = oi."orderId" JOIN paid ON paid.id = oi."orderId"
        WHERE oi."productId" <> ${productId}
        GROUP BY oi."productId"
      )
      SELECT pairs.id, pairs.together,
        (SELECT COUNT(DISTINCT paid."userId")::int FROM "OrderItem" oi JOIN paid ON paid.id = oi."orderId" WHERE oi."productId" = pairs.id) AS popularity
      FROM pairs`;
    const ids = rankTogether(rows, 6);
    if (!ids.length) return [];
    const products = await db.product.findMany({ where: { id: { in: ids }, active: true }, include: firstImage });
    return ids.map((id) => products.find((p) => p.id === id)).filter((p) => !!p);
  },
  { tags: [CATALOG_TAG], revalidate: 3600 },
);

/** Browsing pages 1–20 without a search (category, filters, sort) are cached; searches stay live (rate limited, D-069). */
export const MAX_CACHED_PAGE = 20;
const browseCached = cached("browse", (f: Filters) => queryProducts(f), { tags: [CATALOG_TAG], revalidate: PRODUCTS_TTL });

export async function browseProducts(f: Filters, affinity: Affinity | null = null) {
  if (f.q) return queryProducts(f, affinity); // searches may be personal (D-085): never cached
  if (f.page > MAX_CACHED_PAGE) return queryProducts(f);
  return browseCached(f);
}
