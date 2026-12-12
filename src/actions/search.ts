"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { parseArgs, zId } from "@/lib/validate";
import { refreshSearchCaches } from "@/lib/search";
import { normalizeText } from "@/lib/search-text";
import { SEARCH_TERM_KINDS } from "@/lib/search-popularity";
import type { FormState } from "./admin";

/**
 * The shop's search words (D-070), managed on /admin/search: pinned searches (offered as popular until real
 * ones take over), hidden searches (never suggested, e.g. an offensive word someone typed a lot) and synonyms.
 * Any admin may change them; each change is in the activity log.
 */

const Args = z.object({
  kind: z.enum(["pinned", "hidden", "synonym"]),
  term: z.string().max(200),
  value: z.string().max(300).optional(),
});

export async function saveSearchTerm(kind: string, term: string, value?: string): Promise<FormState> {
  await requireAdmin();
  const a = parseArgs(Args, { kind, term, value });
  const t = normalizeText(a.term);
  if (t.length < 2) return { error: "Type at least 2 letters." };
  if (t.length > 60) return { error: "Keep it under 60 letters." };

  let words: string | null = null;
  if (a.kind === "synonym") {
    if (t.includes(" ")) return { error: "A synonym is one word (what customers type), e.g. “rucksack”." };
    words = normalizeText(a.value ?? "").split(" ").filter((w) => w && w !== t).join(" ") || null;
    if (!words) return { error: "Add the word(s) it should also find, e.g. “backpack”." };
  }

  const before = await db.searchTerm.findUnique({ where: { kind_term: { kind: a.kind, term: t } } });
  await db.searchTerm.upsert({
    where: { kind_term: { kind: a.kind, term: t } },
    create: { kind: a.kind, term: t, value: words },
    update: { value: words },
  });
  const label = SEARCH_TERM_KINDS[a.kind];
  await audit({
    action: before ? "search.term_update" : "search.term_add",
    entity: "search",
    summary: a.kind === "synonym" ? `${before ? "Changed" : "Added"} synonym “${t}” → ${words}` : `${label}: “${t}”`,
    before: before ? { value: before.value } : undefined,
    after: { kind: a.kind, term: t, value: words },
  });
  refreshSearchCaches();
  revalidatePath("/admin/search");
  return { ok: true };
}

export async function removeSearchTerm(id: string): Promise<FormState> {
  await requireAdmin();
  parseArgs(zId, id, "search term id");
  const row = await db.searchTerm.findUnique({ where: { id } });
  if (!row) return { ok: true }; // already gone (another tab)
  await db.searchTerm.delete({ where: { id } });
  const label = SEARCH_TERM_KINDS[row.kind as keyof typeof SEARCH_TERM_KINDS] ?? row.kind;
  await audit({
    action: "search.term_remove",
    entity: "search",
    summary: `Removed ${label.toLowerCase()} “${row.term}”${row.value ? ` → ${row.value}` : ""}`,
    before: { kind: row.kind, term: row.term, value: row.value },
  });
  refreshSearchCaches();
  revalidatePath("/admin/search");
  return { ok: true };
}
