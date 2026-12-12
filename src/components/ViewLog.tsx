"use client";

import { useEffect } from "react";

/**
 * On the product page (D-085): tells the server the product was viewed, for "Recently viewed" and personal
 * ranking. From the browser, so link prefetches never count. At most once a minute per product per tab:
 * React runs effects twice in development, and a first-time visitor has no cookie yet (two requests would
 * make two visitors).
 */
const sentAt = new Map<string, number>();

export function ViewLog({ slug }: { slug: string }) {
  useEffect(() => {
    const last = sentAt.get(slug);
    if (last && Date.now() - last < 60_000) return;
    sentAt.set(slug, Date.now());
    void fetch("/api/views", { method: "POST", body: JSON.stringify({ slug }), keepalive: true }).catch(() => {});
  }, [slug]);
  return null;
}
