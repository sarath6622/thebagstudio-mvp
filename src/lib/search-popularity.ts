import "server-only";
import { createHmac } from "node:crypto";
import { db } from "./db";
import { ipNetwork } from "./client-ip";
import { REVENUE_STATUSES } from "./utils";

/**
 * Popularity for search (D-083): popular and trending searches from the search log, bestsellers from paid
 * orders, and the words the shop manages in the admin (pinned / hidden / synonyms). Everything is computed
 * from the raw rows and cached per server instance for a few minutes: at this shop's size that's cheaper and
 * simpler than summary tables kept up to date by a cron job.
 *
 * Popular searches are shown to everyone, so they must be hard to fake: a search only counts once people on
 * MIN_NETWORKS different networks made it, it has to find products, and the shop can hide any search.
 */

/** Different networks (IP /24 or /64) that must have made a search before it's offered to others. */
export const MIN_NETWORKS = 3;
const POPULAR_DAYS = 30;
const TRENDING_DAYS = 7;
const POPULAR_TTL_MS = 10 * 60_000;
const TERMS_TTL_MS = 2 * 60_000;

/**
 * Search text that is never stored: 5+ digits in a row are phone numbers, PIN codes or order numbers, also when
 * written in groups ("98 7654 3210", "9876-543-210": normalising turns - and . into spaces), so separators
 * between digits are ignored. Sizes stay searchable: "1000 ml", "bottle 750ml", "trailhead 30".
 */
export const isLoggableQuery = (normalized: string) =>
  normalized.length >= 2 && !/\d{5,}/.test(normalized.replace(/(?<=\d)[\s./-]+(?=\d)/g, ""));

/** A keyed hash of the visitor's network: lets the log count networks without storing anyone's IP address. */
export function networkKey(ip: string | null) {
  const net = ip ? ipNetwork(ip) : "unknown";
  return createHmac("sha256", process.env.AUTH_SECRET ?? "dev").update(`search-network:${net}`).digest("base64url").slice(0, 22);
}

// ── Shop-managed words ───────────────────────────────────────────────────────

export const SEARCH_TERM_KINDS = { pinned: "Pinned search", hidden: "Hidden search", synonym: "Synonym" } as const;
export type SearchTermKind = keyof typeof SEARCH_TERM_KINDS;
export type SearchTerms = { pinned: string[]; hidden: string[]; synonyms: { term: string; value: string | null }[] };

let termsCache: { at: number; value: Promise<SearchTerms> } | null = null;

export function getSearchTerms(): Promise<SearchTerms> {
  if (!termsCache || Date.now() - termsCache.at > TERMS_TTL_MS) {
    const value = db.searchTerm.findMany({ orderBy: { createdAt: "asc" } }).then((rows) => ({
      pinned: rows.filter((r) => r.kind === "pinned").map((r) => r.term),
      hidden: rows.filter((r) => r.kind === "hidden").map((r) => r.term),
      synonyms: rows.filter((r) => r.kind === "synonym").map((r) => ({ term: r.term, value: r.value })),
    }));
    termsCache = { at: Date.now(), value };
    value.catch(() => (termsCache = null));
  }
  return termsCache.value;
}

/** A hidden term hides searches equal to it or containing it as a word ("xyz" hides "xyz bag"). */
export const isHidden = (query: string, hidden: string[]) => {
  const words = query.split(" ");
  return hidden.some((h) => query === h || (!h.includes(" ") && words.includes(h)) || (h.includes(" ") && ` ${query} `.includes(` ${h} `)));
};

// ── Search statistics ────────────────────────────────────────────────────────

export type QueryStat = {
  query: string;
  searches: number;
  people: number;
  networks: number;
  /** Searches that found at least one product. */
  found: number;
  /** Searches from which a product was opened. */
  clicks: number;
  /** Products the latest search found. */
  lastResults: number;
  recentPeople: number;
  recentNetworks: number;
};

/** Per-search totals over the last `days` days (the admin report uses this directly). */
export function queryStats(days: number): Promise<QueryStat[]> {
  return db.$queryRaw<QueryStat[]>`
    SELECT query,
      count(*)::int AS searches,
      count(DISTINCT "visitorId")::int AS people,
      count(DISTINCT network)::int AS networks,
      (count(*) FILTER (WHERE results > 0))::int AS found,
      count("clickedProductId")::int AS clicks,
      (array_agg(results ORDER BY "createdAt" DESC))[1]::int AS "lastResults",
      (count(DISTINCT "visitorId") FILTER (WHERE "createdAt" > now() - ${TRENDING_DAYS}::int * interval '1 day'))::int AS "recentPeople",
      (count(DISTINCT network) FILTER (WHERE "createdAt" > now() - ${TRENDING_DAYS}::int * interval '1 day'))::int AS "recentNetworks"
    FROM "SearchEvent"
    WHERE "createdAt" > now() - ${days}::int * interval '1 day'
    GROUP BY query`;
}

/** Pure, unit-tested: which logged searches may be offered to everyone, and which are trending. */
export function rankPopular(stats: QueryStat[], terms: Pick<SearchTerms, "pinned" | "hidden">, days = POPULAR_DAYS) {
  const eligible = stats
    .filter((s) => s.networks >= MIN_NETWORKS && s.lastResults > 0 && s.found * 2 > s.searches && !isHidden(s.query, terms.hidden))
    .sort((a, b) => b.people - a.people || b.searches - a.searches || a.query.localeCompare(b.query));

  // Trending: this week's searchers against the weekly average of the weeks before (at least 2×).
  const weeksBefore = Math.max(1, (days - TRENDING_DAYS) / TRENDING_DAYS);
  const trending = eligible
    .filter((s) => s.recentNetworks >= MIN_NETWORKS)
    .map((s) => ({ s, ratio: s.recentPeople / Math.max(1, (s.people - s.recentPeople) / weeksBefore) }))
    .filter((t) => t.ratio >= 2)
    .sort((a, b) => b.ratio - a.ratio || b.s.recentPeople - a.s.recentPeople)
    .map((t) => t.s.query);

  const pinned = terms.pinned.filter((p) => !isHidden(p, terms.hidden));
  const popular = [...new Set([...pinned, ...eligible.map((s) => s.query)])];
  return { popular, trending, eligible };
}

export type Popularity = { popular: string[]; trending: string[]; peopleByQuery: Map<string, number> };

let popularCache: { at: number; value: Promise<Popularity> } | null = null;

/** Popular and trending searches (pinned first), for the suggestions. Cached 10 minutes. */
export function getPopularity(): Promise<Popularity> {
  if (!popularCache || Date.now() - popularCache.at > POPULAR_TTL_MS) {
    const value = Promise.all([queryStats(POPULAR_DAYS), getSearchTerms()]).then(([stats, terms]) => {
      const { popular, trending, eligible } = rankPopular(stats, terms);
      return { popular, trending, peopleByQuery: new Map(eligible.map((s) => [s.query, s.people])) };
    });
    popularCache = { at: Date.now(), value };
    value.catch(() => (popularCache = null));
  }
  return popularCache.value;
}

// ── Bestsellers ──────────────────────────────────────────────────────────────

let salesCache: { at: number; value: Promise<Map<string, number>> } | null = null;

/**
 * Units sold per product in paid orders (paid, shipped or delivered; cancelled and expired don't count)
 * over the last 30 days, or the last year while fewer than 4 products sold in 30 days (a new shop).
 */
export function getSales(): Promise<Map<string, number>> {
  if (!salesCache || Date.now() - salesCache.at > POPULAR_TTL_MS) {
    const since = (days: number) => new Date(Date.now() - days * 86_400_000);
    const units = (days: number) =>
      db.orderItem.groupBy({
        by: ["productId"],
        where: { order: { status: { in: REVENUE_STATUSES }, createdAt: { gte: since(days) } } },
        _sum: { quantity: true },
      });
    const value = units(30)
      .then(async (rows) => (rows.length >= 4 ? rows : units(365)))
      .then((rows) => new Map(rows.map((r) => [r.productId, r._sum.quantity ?? 0])));
    salesCache = { at: Date.now(), value };
    value.catch(() => (salesCache = null));
  }
  return salesCache.value;
}

/** After an admin change to search words: this server instance picks it up at once (others within minutes). */
export function resetPopularityCaches() {
  termsCache = null;
  popularCache = null;
}
