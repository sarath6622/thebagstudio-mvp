"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { clearViews, forgetSearches, historyOwner } from "@/lib/history";
import { normalizeText } from "@/lib/search-text";
import { parseArgs } from "@/lib/validate";

/*
 * Shoppers clearing their own history (D-085). The caller is whoever holds the session / visitor cookie, and
 * these only ever touch that caller's rows (lib/history.ts `whose`), so there's no id to check.
 */

/** Forget one recent search (the × in the search box), or all of them. */
export async function forgetSearch(query?: string) {
  const q = parseArgs(z.string().max(200).optional(), query);
  if (q === undefined) return void (await forgetSearches(await historyOwner()));
  const one = normalizeText(q);
  if (one) await forgetSearches(await historyOwner(), one); // never "" (that would mean all of them)
}

/** Clear all recent searches (account page). */
export async function clearSearchHistory() {
  await forgetSearches(await historyOwner());
  refresh(); // redraws the page (counts); never revalidatePath("/", "layout") here (D-078)
}

/** Clear recently viewed products (account page, "Clear" on the home row). */
export async function clearViewHistory() {
  await clearViews(await historyOwner());
  refresh();
}
