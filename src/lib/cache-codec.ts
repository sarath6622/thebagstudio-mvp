/**
 * Next's data cache (unstable_cache) stores results as JSON, so a Date comes back as a string on a cache hit but
 * as a Date on the first call. Encoding dates as {"$date": iso} before caching and reviving them after makes
 * both paths return the same types (D-078). Pure, so it's unit-tested without Next.
 */
type Encoded = { $date: string };

const isEncodedDate = (v: unknown): v is Encoded =>
  typeof v === "object" && v !== null && Object.keys(v).length === 1 && typeof (v as Encoded).$date === "string";

export function encodeForCache(value: unknown): unknown {
  if (value instanceof Date) return { $date: value.toISOString() };
  if (Array.isArray(value)) return value.map(encodeForCache);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).map(([k, v]) => [k, encodeForCache(v)]));
  }
  return value;
}

export function decodeFromCache(value: unknown): unknown {
  if (isEncodedDate(value)) return new Date(value.$date);
  if (Array.isArray(value)) return value.map(decodeFromCache);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, decodeFromCache(v)]));
  return value;
}
