import "server-only";
import { db } from "./db";
import { matchProducts } from "./search";
import { normalizeText } from "./search-text";
import { isLoggableQuery, networkKey } from "./search-popularity";
import { policy } from "@/data/business";

/**
 * Writing the search log (D-083). The browser only says "I searched X" / "I opened product Y from that
 * search"; how many products X finds is worked out here, so a script can't make a search look successful.
 * The same visitor repeating a search within 30 minutes (refresh, filters, back button) is one search.
 */

const REPEAT_MS = 30 * 60_000;

export type Visitor = { visitorId: string; ip: string | null; userId: string | null };

async function productIdFor(slug?: string) {
  if (!slug) return null;
  return (await db.product.findUnique({ where: { slug }, select: { id: true } }))?.id ?? null;
}

/** Record a search; returns its id (for a later click), or null when it isn't logged. */
export async function logSearch(
  input: { q: string; exact?: boolean; source: "results" | "suggest"; slug?: string },
  who: Visitor,
): Promise<string | null> {
  const query = normalizeText(input.q);
  if (!isLoggableQuery(query)) return null;

  const [existing, productId] = await Promise.all([
    db.searchEvent.findFirst({
      where: { visitorId: who.visitorId, query, createdAt: { gte: new Date(Date.now() - REPEAT_MS) } },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    }),
    productIdFor(input.slug),
  ]);
  if (existing) {
    if (productId) await db.searchEvent.updateMany({ where: { id: existing.id, clickedProductId: null }, data: { clickedProductId: productId } });
    return existing.id;
  }

  const match = await matchProducts(input.q, { correct: !input.exact });
  const created = await db.searchEvent.create({
    data: {
      query,
      results: match.scores.size,
      corrected: match.understood.corrected ? match.understood.words.join(" ") : null,
      source: input.source,
      visitorId: who.visitorId,
      network: networkKey(who.ip),
      userId: who.userId,
      clickedProductId: productId,
    },
    select: { id: true },
  });
  return created.id;
}

/** A product opened from a search's results. Only the visitor who made the search can mark it; the first click counts. */
export async function logSearchClick(id: string, slug: string, visitorId: string) {
  const productId = await productIdFor(slug);
  if (!productId) return;
  await db.searchEvent.updateMany({ where: { id, visitorId, clickedProductId: null }, data: { clickedProductId: productId } });
}

/** Daily cron: raw searches are kept policy.retention.historyDays (90). */
export async function pruneSearchEvents() {
  const res = await db.searchEvent.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - policy.retention.historyDays * 86_400_000) } } });
  return res.count;
}
