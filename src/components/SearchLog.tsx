"use client";

import { useEffect, useRef } from "react";
import { logSearchBeacon } from "./SearchBar";

/**
 * One request per search per 30 minutes in this tab. React runs effects twice in development and the component
 * remounts on filter changes; without this a first-time visitor (no cookie yet) could be counted twice. After
 * 30 minutes (the server's own repeat window, lib/search-log.ts) the same search is logged again, so a tab left
 * open doesn't swallow later searches and clicks.
 */
const REPEAT_MS = 30 * 60_000;
const sent = new Map<string, { at: number; id: Promise<string | null> }>();

function logOnce(q: string, exact: boolean) {
  const key = `${exact ? "=" : "~"}${q}`;
  const hit = sent.get(key);
  let p = hit && Date.now() - hit.at < REPEAT_MS ? hit.id : undefined;
  if (!p) {
    p = fetch("/api/search/log", { method: "POST", body: JSON.stringify({ type: "search", q, exact, source: "results" }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { id?: string | null } | null) => d?.id ?? null)
      .catch(() => null);
    sent.set(key, { at: Date.now(), id: p });
  }
  return p;
}

/**
 * On the results page (D-084): reports the search once it's shown, then the first product opened from the
 * results (links inside `[data-search-results]`). Logged from the browser rather than while rendering, so
 * link prefetches and server re-renders never count as searches; the server dedupes refreshes.
 */
export function SearchLog({ q, exact }: { q: string; exact: boolean }) {
  const id = useRef<string | null>(null);

  useEffect(() => {
    let live = true;
    id.current = null;
    void logOnce(q, exact).then((logged) => {
      if (live) id.current = logged;
    });

    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("[data-search-results] a[href^='/products/']");
      const slug = link?.getAttribute("href")?.split("/")[2]?.split("?")[0];
      if (slug && id.current) logSearchBeacon({ type: "click", id: id.current, slug });
    };
    document.addEventListener("click", onClick, true);
    return () => {
      live = false;
      document.removeEventListener("click", onClick, true);
    };
  }, [q, exact]);

  return null;
}
