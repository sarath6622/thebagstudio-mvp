/**
 * Recommendation scoring (D-081). Pure functions, no database, unit-tested in recommend.test.ts.
 * The queries that feed them are in lib/history.ts (personal) and lib/storefront.ts (shared, cached).
 */

// ── Personal ranking ──────────────────────────────────────────────────────────

/** Something a shopper did with a product: viewed it (weight = views, capped) or bought it (heavier). */
export type Signal = { categoryId: string; color: string | null; weight: number };

/** What a shopper leans towards: the share (0–1) of their signals per category and per colour. */
export type Affinity = { categories: Record<string, number>; colors: Record<string, number> };

export const MIN_SIGNALS = 3; // fewer views than this says nothing about taste
export const VIEW_WEIGHT_CAP = 3; // opening one product ten times shouldn't outweigh everything else
export const BOUGHT_WEIGHT = 5;
const CATEGORY_POINTS = 6;
const COLOR_POINTS = 4;

export function buildAffinity(signals: Signal[]): Affinity | null {
  const total = signals.reduce((s, x) => s + x.weight, 0);
  if (total < MIN_SIGNALS) return null;
  const categories: Record<string, number> = {};
  const colors: Record<string, number> = {};
  for (const s of signals) {
    categories[s.categoryId] = (categories[s.categoryId] ?? 0) + s.weight / total;
    if (s.color) {
      const c = s.color.toLowerCase();
      colors[c] = (colors[c] ?? 0) + s.weight / total;
    }
  }
  return { categories, colors };
}

/**
 * Extra points for a search result that matches the shopper's taste: at most 10, while matching the name
 * alone is worth 25+ (lib/search.ts), so it reorders close results and never buries what was typed.
 */
export function affinityBoost(a: Affinity | null, p: { categoryId: string; color: string | null }): number {
  if (!a) return 0;
  const cat = Object.hasOwn(a.categories, p.categoryId) ? a.categories[p.categoryId] : 0;
  const col = p.color && Object.hasOwn(a.colors, p.color.toLowerCase()) ? a.colors[p.color.toLowerCase()] : 0;
  return CATEGORY_POINTS * cat + COLOR_POINTS * col;
}

// ── Similar products ──────────────────────────────────────────────────────────

export type SimilarCandidate = {
  id: string;
  categoryId: string;
  parentId: string | null;
  price: number;
  color: string | null;
  material: string | null;
  stock: number;
  ratingCount: number;
};

/**
 * "Similar products": same kind of product first, then a similar price (±30%), the same colour or material.
 * Out-of-stock products go to the end (still shown when nothing else fits), reviews break ties.
 */
export function similarScore(base: SimilarCandidate, c: SimilarCandidate): number {
  let s = 0;
  if (c.categoryId === base.categoryId) s += 6; // more than price + colour + material together: same kind first
  else if (base.parentId && c.parentId === base.parentId) s += 1.5;
  if (base.price > 0 && Math.abs(c.price - base.price) / base.price <= 0.3) s += 2;
  if (base.color && c.color && c.color.toLowerCase() === base.color.toLowerCase()) s += 1;
  if (base.material && c.material && c.material.toLowerCase() === base.material.toLowerCase()) s += 1;
  if (c.stock <= 0) s -= 11; // more than every bonus together: always after the ones in stock
  return s + Math.min(c.ratingCount, 50) / 100;
}

export function rankSimilar<T extends SimilarCandidate>(base: SimilarCandidate, candidates: T[], n = 4): T[] {
  return candidates
    .filter((c) => c.id !== base.id)
    .map((c) => ({ c, s: similarScore(base, c) }))
    .sort((a, b) => b.s - a.s || a.c.id.localeCompare(b.c.id))
    .slice(0, n)
    .map((x) => x.c);
}

// ── Frequently bought together ────────────────────────────────────────────────

/** For one product: another product, how many customers bought both, and how many bought the other at all. */
export type CoPurchase = { id: string; together: number; popularity: number };

export const MIN_TOGETHER = 2; // customers; one shared order is a coincidence

/**
 * Best companions first. Raw "bought together" counts favour whatever sells most (everyone's order has the
 * bestseller in it), so the count is divided by √(how many bought the other product), the cosine similarity
 * of item-to-item recommendations (Linden, Smith & York 2003).
 */
export function rankTogether(rows: CoPurchase[], n = 3): string[] {
  return rows
    .filter((r) => r.together >= MIN_TOGETHER && r.popularity > 0)
    .map((r) => ({ id: r.id, s: r.together / Math.sqrt(r.popularity) }))
    .sort((a, b) => b.s - a.s || a.id.localeCompare(b.id))
    .slice(0, n)
    .map((r) => r.id);
}
