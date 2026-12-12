import "server-only";
import { db } from "./db";
import {
  buildPhrases,
  canonicalQuery,
  matchesAllGroups,
  mergeSynonyms,
  normalizeText,
  suggestPhrases,
  toTsQuery,
  understandQuery,
  type Synonyms,
  type Understood,
  type Vocabulary,
} from "./search-text";
import { getPopularity, getSearchTerms, isHidden, resetPopularityCaches, type Popularity } from "./search-popularity";

/**
 * Product search (D-082): used by the results page (lib/catalog.ts) and the suggestions while typing
 * (/api/search/suggest). Postgres full-text search does the matching and ranking; spelling fixes, synonyms
 * and suggested searches come from the shop's own words (lib/search-text.ts), loaded here and cached briefly.
 * No extension or extra column is needed. At a few thousand products this is still a few milliseconds;
 * beyond that, store the search document in an indexed column (or move to a search engine behind this file).
 */

const DEFAULT_BRAND = "The Bag Studio";
const CATALOG_TTL_MS = 2 * 60_000;

type CategoryEntry = { name: string; slug: string; parentName: string | null; words: string; count: number };
type Catalog = { vocab: Vocabulary; synonyms: Synonyms; phrases: Map<string, number>; categories: CategoryEntry[] };

async function loadCatalog(): Promise<Catalog> {
  const [products, categories, terms] = await Promise.all([
    db.product.findMany({
      where: { active: true },
      select: { name: true, brand: true, color: true, material: true, capacity: true, categoryId: true, category: { select: { name: true } } },
    }),
    db.category.findMany({ select: { id: true, name: true, slug: true, parentId: true, parent: { select: { name: true } } } }),
    getSearchTerms(),
  ]);

  const vocab: Vocabulary = new Map();
  const addWords = (text: string | null | undefined) => {
    for (const w of normalizeText(text ?? "").split(" ")) if (w.length >= 2) vocab.set(w, (vocab.get(w) ?? 0) + 1);
  };
  for (const p of products) [p.name, p.brand, p.color, p.material, p.capacity, p.category.name].forEach(addWords);
  for (const c of categories) addWords(c.name);

  const count = new Map<string, number>();
  for (const p of products) count.set(p.categoryId, (count.get(p.categoryId) ?? 0) + 1);
  for (const c of categories) if (c.parentId) count.set(c.parentId, (count.get(c.parentId) ?? 0) + (count.get(c.id) ?? 0));

  return {
    vocab,
    synonyms: mergeSynonyms(terms.synonyms),
    phrases: buildPhrases(products.map((p) => ({ ...p, category: p.category.name })), DEFAULT_BRAND),
    categories: categories.map((c) => ({
      name: c.name,
      slug: c.slug,
      parentName: c.parent?.name ?? null,
      words: normalizeText(c.name),
      count: count.get(c.id) ?? 0,
    })),
  };
}

let cached: { at: number; value: Promise<Catalog> } | null = null;

/** The shop's words, suggested searches and categories. Rebuilt every 2 minutes, so new products show up quickly. */
function getCatalog(): Promise<Catalog> {
  if (!cached || Date.now() - cached.at > CATALOG_TTL_MS) {
    const value = loadCatalog();
    cached = { at: Date.now(), value };
    value.catch(() => (cached = null)); // don't keep a failed load
  }
  return cached.value;
}

/** After the shop changes its search words in the admin: rebuild on the next search (this server instance). */
export function refreshSearchCaches() {
  cached = null;
  resetPopularityCaches();
}

type Row = { id: string; score: number };

/**
 * Matching products, best first. The score adds up (weights are deliberately simple; tune them here):
 *   100  the whole name is what was typed          40  the name starts with it
 *    25  every word is in the name                 ×60 full-text rank: name (A) > category (B) >
 *                                                       brand/colour/material/size (C) > description (D)
 *   0–6  number of reviews (log), −4…+4 rating       2  featured
 *  −30  out of stock (moved down, not hidden: someone looking for it should still find it)
 */
async function runMatch(tsq: string, typed: string, limit: number): Promise<Row[]> {
  return db.$queryRaw<Row[]>`
    SELECT p.id, (
        CASE WHEN n.name = ${typed} THEN 100 ELSE 0 END
      + CASE WHEN n.name LIKE ${`${typed}%`} THEN 40 ELSE 0 END
      + CASE WHEN to_tsvector('english', p.name) @@ q.tsq THEN 25 ELSE 0 END
      + ts_rank(d.doc, q.tsq) * 60
      + LEAST(ln(1 + p."ratingCount"), 3) * 2
      + CASE WHEN p."ratingCount" > 0 THEN (p."ratingAvg" - 3) * 2 ELSE 0 END
      + CASE WHEN p.featured THEN 2 ELSE 0 END
      + CASE WHEN p.stock > 0 THEN 0 ELSE -30 END
    )::float8 AS score
    FROM "Product" p
    JOIN "Category" c ON c.id = p."categoryId"
    LEFT JOIN "Category" pc ON pc.id = c."parentId"
    CROSS JOIN LATERAL (SELECT btrim(regexp_replace(lower(p.name), '[^a-z0-9.]+', ' ', 'g')) AS name) n
    CROSS JOIN LATERAL (SELECT
         setweight(to_tsvector('english', p.name), 'A')
      || setweight(to_tsvector('english', c.name || ' ' || coalesce(pc.name, '')), 'B')
      || setweight(to_tsvector('english', concat_ws(' ', p.brand, p.color, p.material, p.capacity)), 'C')
      || setweight(to_tsvector('english', p.description), 'D') AS doc) d
    CROSS JOIN (SELECT to_tsquery('english', ${tsq}) AS tsq) q
    WHERE p.active AND d.doc @@ q.tsq
    ORDER BY score DESC, p.id
    LIMIT ${limit}`;
}

export type ProductMatch = {
  understood: Understood;
  /** Product id → score, best first. */
  scores: Map<string, number>;
  /** No product had every word, so these match some of them. */
  relaxed: boolean;
};

/** Products matching a search. `correct: false` = search exactly what was typed ("Search instead for …"). */
export async function matchProducts(raw: string, opts: { correct?: boolean; partial?: boolean; limit?: number } = {}): Promise<ProductMatch> {
  const { vocab, synonyms } = await getCatalog();
  const understood = understandQuery(raw, vocab, { ...opts, synonyms });
  const limit = opts.limit ?? 1000;
  const typed = understood.words.join(" ");
  const tsq = toTsQuery(understood.groups);
  let rows = tsq ? await runMatch(tsq, typed, limit) : [];
  let relaxed = false;
  if (!rows.length && understood.groups.length > 1) {
    rows = await runMatch(toTsQuery(understood.groups, true), typed, limit);
    relaxed = rows.length > 0;
  }
  return { understood, scores: new Map(rows.map((r) => [r.id, r.score])), relaxed };
}

export type Suggestions = {
  /** The spelling-fixed query, when a fix was made (also the first suggested search). */
  corrected: string | null;
  /** Suggested searches; with an empty box, the popular ones. */
  queries: string[];
  /** Empty box only: searches growing fastest this week. */
  trending: string[];
  categories: { name: string; slug: string; parentName: string | null }[];
  products: { slug: string; name: string; price: number; mrp: number; inStock: boolean; image: string | null }[];
};

export const NO_SUGGESTIONS: Suggestions = { corrected: null, queries: [], trending: [], categories: [], products: [] };

/** Popular and trending searches as shown to others: spelled right, duplicates merged (people added up). */
function shownPopularity(p: Popularity, catalog: Catalog) {
  const people = new Map<string, number>();
  const canon = (q: string) => {
    const c = canonicalQuery(q, catalog.vocab, catalog.synonyms) || q;
    people.set(c, (people.get(c) ?? 0) + (p.peopleByQuery.get(q) ?? 0));
    return c;
  };
  const popular = [...new Set(p.popular.map(canon))];
  const trending = [...new Set(p.trending.map(canon))];
  return { popular, trending, people };
}

/** What to show when the search box is focused but empty: trending, then popular searches (pinned first). */
export async function suggestEmpty(): Promise<Suggestions> {
  const [catalog, popularity] = await Promise.all([getCatalog(), getPopularity()]);
  const { popular, trending } = shownPopularity(popularity, catalog);
  const top = trending.slice(0, 3);
  return { ...NO_SUGGESTIONS, trending: top, queries: popular.filter((p) => !top.includes(p)).slice(0, 6) };
}

/** What to show under the search box while the customer types. */
export async function suggest(raw: string): Promise<Suggestions> {
  const [catalog, popularity, terms] = await Promise.all([getCatalog(), getPopularity(), getSearchTerms()]);
  const q = understandQuery(raw, catalog.vocab, { partial: true, synonyms: catalog.synonyms });
  if (!q.groups.length) return NO_SUGGESTIONS;
  const typed = q.words.join(" ");

  const match = await matchProducts(raw, { partial: true, limit: 4 });
  const ids = match.relaxed ? [] : [...match.scores.keys()]; // half-matching products make poor suggestions
  const found = ids.length
    ? await db.product.findMany({
        where: { id: { in: ids } },
        select: { id: true, slug: true, name: true, price: true, mrp: true, stock: true, images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } },
      })
    : [];
  const products = ids
    .map((id) => found.find((p) => p.id === id))
    .filter((p) => !!p)
    .map((p) => ({ slug: p.slug, name: p.name, price: p.price, mrp: p.mrp, inStock: p.stock > 0, image: p.images[0]?.url ?? null }));

  // Searches other shoppers made (most people first) lead; phrases built from the catalogue fill the rest.
  const shown = shownPopularity(popularity, catalog);
  const popular = shown.popular
    .filter((p) => matchesAllGroups(p, q.groups))
    .sort((a, b) => Number(!a.startsWith(typed)) - Number(!b.startsWith(typed)) || (shown.people.get(b) ?? 0) - (shown.people.get(a) ?? 0));
  const phrases = suggestPhrases(catalog.phrases, q, 8).filter((p) => !isHidden(p, terms.hidden));
  let queries = [...new Set([...popular, ...phrases])].slice(0, 4);
  if (q.corrected) queries = [typed, ...queries.filter((s) => s !== typed)].slice(0, 4);

  const categories = catalog.categories
    .filter((c) => c.count > 0 && matchesAllGroups(c.words, q.groups))
    .sort((a, b) => Number(!a.words.startsWith(typed)) - Number(!b.words.startsWith(typed)) || b.count - a.count)
    .slice(0, 3)
    .map(({ name, slug, parentName }) => ({ name, slug, parentName }));

  return { corrected: q.corrected ? typed : null, queries, trending: [], categories, products };
}
