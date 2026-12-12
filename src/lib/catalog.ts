import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { REVENUE_STATUSES } from "./utils";
import { matchProducts } from "./search";
import { getSales } from "./search-popularity";
import { affinityBoost, type Affinity } from "./recommend";

export type SearchParams = Record<string, string | string[] | undefined>;

export const SORTS = {
  relevance: "Featured",
  bestselling: "Bestselling",
  "price-asc": "Price: Low to High",
  "price-desc": "Price: High to Low",
  rating: "Avg. Customer Review",
  newest: "Newest Arrivals",
} as const;
export type SortKey = keyof typeof SORTS;

const PAGE_SIZE = 24;

const list = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v : v ? v.split(",") : []).map((s) => s.trim()).filter(Boolean);
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const num = (v: string | string[] | undefined) => {
  const n = Number(one(v));
  return Number.isFinite(n) && one(v) !== "" ? n : undefined;
};

export function parseFilters(sp: SearchParams) {
  const sort = one(sp.sort) as SortKey;
  return {
    q: one(sp.q).trim().slice(0, 100), // longer queries only cost the database (D-069)
    category: one(sp.category),
    minPrice: num(sp.minPrice), // rupees
    maxPrice: num(sp.maxPrice),
    rating: num(sp.rating),
    colors: list(sp.color),
    materials: list(sp.material),
    capacities: list(sp.capacity),
    brands: list(sp.brand),
    inStock: one(sp.inStock) === "1",
    exact: one(sp.exact) === "1", // "Search instead for …": no spelling fixes
    sort: (sort in SORTS ? sort : "relevance") as SortKey,
    page: Math.max(1, num(sp.page) ?? 1),
  };
}
export type Filters = ReturnType<typeof parseFilters>;

async function categoryIds(slug: string) {
  if (!slug) return undefined;
  const cat = await db.category.findUnique({ where: { slug }, include: { children: true } });
  if (!cat) return [];
  return [cat.id, ...cat.children.map((c) => c.id)];
}

/**
 * Base scope = search + category; facets are computed from this so options don't vanish as you filter.
 * The search itself runs first (lib/search.ts, D-082) and arrives here as the ids it matched.
 */
function baseWhere(catIds?: string[], matchedIds?: string[]): Prisma.ProductWhereInput {
  const where: Prisma.ProductWhereInput = { active: true };
  if (catIds) where.categoryId = { in: catIds };
  if (matchedIds) where.id = { in: matchedIds };
  return where;
}

/** What the results page says about the search: the spelling fix it made, or that only some words matched. */
export type SearchInfo = { corrected: string | null; relaxed: boolean };

/**
 * One page of products for parsed filters, with facets. Store pages call it through browseProducts
 * (lib/storefront.ts), which caches it. `affinity` (the shopper's taste, lib/history.ts) gently reorders a
 * search sorted by best match (D-084); it is ignored otherwise, so cached pages never depend on who's looking.
 */
export async function queryProducts(f: Filters, affinity: Affinity | null = null) {
  const [catIds, match] = await Promise.all([categoryIds(f.category), f.q ? matchProducts(f.q, { correct: !f.exact }) : null]);
  const scores = match?.scores;
  const search: SearchInfo | null = match
    ? { corrected: match.understood.corrected ? match.understood.words.join(" ") : null, relaxed: match.relaxed }
    : null;
  const base = baseWhere(catIds, scores && [...scores.keys()]);

  const where: Prisma.ProductWhereInput = { ...base };
  const price: Prisma.IntFilter = {};
  if (f.minPrice !== undefined) price.gte = Math.round(f.minPrice * 100);
  if (f.maxPrice !== undefined) price.lte = Math.round(f.maxPrice * 100);
  if (Object.keys(price).length) where.price = price;
  if (f.rating) where.ratingAvg = { gte: f.rating };
  if (f.colors.length) where.color = { in: f.colors };
  if (f.materials.length) where.material = { in: f.materials };
  if (f.capacities.length) where.capacity = { in: f.capacities };
  if (f.brands.length) where.brand = { in: f.brands };
  if (f.inStock) where.stock = { gt: 0 };

  const orderBy: Prisma.ProductOrderByWithRelationInput[] =
    f.sort === "price-asc"
      ? [{ price: "asc" }]
      : f.sort === "price-desc"
        ? [{ price: "desc" }]
        : f.sort === "rating"
          ? [{ ratingAvg: "desc" }, { ratingCount: "desc" }]
          : f.sort === "newest"
            ? [{ createdAt: "desc" }]
            : [{ featured: "desc" }, { ratingCount: "desc" }, { createdAt: "desc" }];

  const include = { images: { orderBy: { sortOrder: "asc" }, take: 1 }, category: true } satisfies Prisma.ProductInclude;

  // A search sorted by relevance is ordered by its scores, "Bestselling" by units sold (D-083); everything
  // else by the columns above.
  const page = async () => {
    const ranking = scores && f.sort === "relevance" ? scores : f.sort === "bestselling" ? await getSales() : null;
    if (!ranking) {
      const [total, products] = await Promise.all([
        db.product.count({ where }),
        db.product.findMany({ where, orderBy, skip: (f.page - 1) * PAGE_SIZE, take: PAGE_SIZE, include }),
      ]);
      return { total, products };
    }
    const personal = ranking === scores ? affinity : null;
    const ids = (await db.product.findMany({ where, select: { id: true, featured: true, ratingCount: true, categoryId: true, color: true } }))
      .map((r) => ({ ...r, rank: (ranking.get(r.id) ?? 0) + affinityBoost(personal, r) }))
      .sort(
        (a, b) =>
          b.rank - a.rank ||
          Number(b.featured) - Number(a.featured) ||
          b.ratingCount - a.ratingCount ||
          a.id.localeCompare(b.id),
      )
      .map((r) => r.id);
    const pageIds = ids.slice((f.page - 1) * PAGE_SIZE, f.page * PAGE_SIZE);
    const rows = pageIds.length ? await db.product.findMany({ where: { id: { in: pageIds } }, include }) : [];
    return { total: ids.length, products: pageIds.map((id) => rows.find((r) => r.id === id)!).filter(Boolean) };
  };

  const [{ total, products }, facets] = await Promise.all([page(), getFacets(base)]);

  return { filters: f, search, total, products, facets, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

async function getFacets(base: Prisma.ProductWhereInput) {
  const group = async (field: "color" | "material" | "capacity" | "brand") => {
    const rows = (await db.product.groupBy({
      by: [field],
      where: base,
      _count: { _all: true },
    })) as unknown as ({ _count: { _all: number } } & Record<typeof field, string | null>)[];
    return rows
      .filter((r) => r[field])
      .map((r) => ({ value: r[field] as string, count: r._count._all }))
      .sort((a, b) => a.value.localeCompare(b.value, undefined, { numeric: true }));
  };
  const [colors, materials, capacities, brands] = await Promise.all([
    group("color"),
    group("material"),
    group("capacity"),
    group("brand"),
  ]);
  return { colors, materials, capacities, brands };
}
export type Facets = Awaited<ReturnType<typeof getFacets>>;

/** Live category tree for the admin. Store pages use the cached getStoreCategories (lib/storefront.ts). */
export async function getCategories() {
  return db.category.findMany({
    where: { parentId: null },
    orderBy: { sortOrder: "asc" },
    include: { children: { orderBy: { sortOrder: "asc" } } },
  });
}

/** Recompute cached rating aggregates on a product after a review change. */
export async function refreshRating(productId: string) {
  const agg = await db.review.aggregate({
    where: { productId, hidden: false },
    _avg: { rating: true },
    _count: { _all: true },
  });
  await db.product.update({
    where: { id: productId },
    data: { ratingAvg: Math.round((agg._avg.rating ?? 0) * 10) / 10, ratingCount: agg._count._all },
  });
}

/** True if the user has a paid/shipped/delivered order containing this product. */
export async function hasBought(userId: string, productId: string) {
  return !!(await db.orderItem.findFirst({
    where: { productId, order: { userId, status: { in: REVENUE_STATUSES } } },
    select: { id: true },
  }));
}
