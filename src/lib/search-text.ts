import { SEARCH_SYNONYMS } from "@/data/search-synonyms";

/**
 * Query understanding for product search (D-083). Pure functions (no database), unit-tested in
 * search-text.test.ts; lib/search.ts feeds them the shop's vocabulary and runs the SQL.
 *
 * Pipeline: normalise text and units → split into words (stop words dropped) → fix spelling against the
 * shop's own words → add synonyms → build a Postgres tsquery (every word must match; each word may match
 * any of its synonyms; words of 3+ letters also match as the start of a word, so "bott" finds "bottle").
 */

export const MAX_QUERY_LENGTH = 80;
const MAX_TERMS = 6;

/** Words that carry no meaning in a product search. */
const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "for", "with", "without", "of", "in", "on", "to", "my", "me", "i", "is", "by",
  "from", "at", "buy", "online", "best", "good", "nice", "new", "latest", "price", "rs", "inr", "cheap", "item", "items",
]);

/** Lower-case, accents removed, punctuation → spaces, units written one way ("1 litre" → "1l", "1000 ml" → "1l"). */
export function normalizeText(raw: string): string {
  let s = raw.slice(0, MAX_QUERY_LENGTH * 2).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  s = s.replace(/(\d)\s*["”″]/g, "$1 inch "); // 14" → 14 inch
  s = s.replace(/[^a-z0-9.]+/g, " ");
  s = s.replace(/(?<!\d)\.|\.(?!\d)/g, " "); // keep dots only inside numbers (15.6)
  s = s.replace(/\b(\d+(?:\.\d+)?)\s*(?:l|lt|ltr|ltrs|litre|litres|liter|liters)\b/g, "$1l");
  s = s.replace(/\b(\d+)\s*(?:ml|mls|millilitre|millilitres|milliliter|milliliters)\b/g, (_, n: string) => {
    const v = Number(n);
    return v >= 1000 && v % 100 === 0 ? `${v / 1000}l` : `${v}ml`;
  });
  s = s.replace(/\b(\d+(?:\.\d+)?)\s*(?:inch|inches|in)\b/g, "$1 inch");
  return s.replace(/\s+/g, " ").trim().slice(0, MAX_QUERY_LENGTH);
}

/** Meaningful words of a normalised query, in order, without repeats. */
export function tokenize(normalized: string): string[] {
  const out: string[] = [];
  for (const w of normalized.split(" ")) {
    if (!w || STOPWORDS.has(w) || out.includes(w)) continue;
    if (w.length < 2 && !/\d/.test(w)) continue;
    out.push(w);
    if (out.length === MAX_TERMS) break;
  }
  return out;
}

/** Edit distance counting a swap of neighbouring letters as one edit ("botlte" → "bottle" = 1). Stops early past `max`. */
export function editDistance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}

/** Word → how many times it appears in the shop's product names, categories and attributes. */
export type Vocabulary = Map<string, number>;

/** Word → other words that should also match: the built-in list plus the shop's own (admin, D-084). */
export type Synonyms = Record<string, string[]>;

/** The built-in synonyms with the shop's added on top (a shop entry adds to a built-in one, never removes). */
export function mergeSynonyms(extra: { term: string; value: string | null }[]): Synonyms {
  const out: Synonyms = { ...SEARCH_SYNONYMS };
  for (const { term, value } of extra) {
    const words = normalizeText(value ?? "").split(" ").filter((w) => w && w !== term);
    if (term && words.length) out[term] = [...new Set([...(out[term] ?? []), ...words])];
  }
  return out;
}

/** How many typos a word of this length may have and still be corrected. */
function allowedEdits(word: string, candidate: string) {
  if (word.length <= 3) return word[0] === candidate[0] ? 1 : 0;
  if (word.length <= 5) return word[0] === candidate[0] ? 2 : 1;
  return word.length >= 9 ? 3 : 2;
}

/**
 * The shop's word closest to `word`, or `word` itself when it is already known (exactly, as a plural, as a
 * synonym, or as the start of a known word) or nothing is close enough. `partial` = the customer may still be
 * typing it, so "botl" may become "bottle" (compared with the start of each word).
 */
export function correctWord(word: string, vocab: Vocabulary, partial = false, synonyms: Synonyms = SEARCH_SYNONYMS): string {
  if (word.length < 3 || /\d/.test(word) || vocab.has(word) || Object.hasOwn(synonyms, word)) return word;
  if (word.endsWith("s") && vocab.has(word.slice(0, -1))) return word;
  for (const w of vocab.keys()) if (w.startsWith(word)) return word;

  let best: { w: string; d: number; n: number } | null = null;
  for (const [w, n] of vocab) {
    if (w.length < 3 || /\d/.test(w)) continue;
    const max = allowedEdits(word, w);
    if (!max) continue;
    let d = editDistance(word, w, max);
    if (partial && w.length > word.length) {
      for (let len = word.length - 1; len <= word.length + 1; len++) d = Math.min(d, editDistance(word, w.slice(0, len), max));
    }
    if (d > max) continue;
    if (!best || d < best.d || (d === best.d && n > best.n)) best = { w, d, n };
  }
  if (!best) return word;
  // Prefer the singular when both forms are shop words ("botl" → "bottle", not "bottles").
  return best.w.endsWith("s") && vocab.has(best.w.slice(0, -1)) ? best.w.slice(0, -1) : best.w;
}

export type Understood = {
  /** Normalised text, e.g. "copr botl 1l". */
  normalized: string;
  /** Words after spelling fixes, e.g. ["copper", "bottle", "1l"]. */
  words: string[];
  /** True when a spelling fix changed at least one word. */
  corrected: boolean;
  /** One list per word: the word and its synonyms. Every list must match. */
  groups: string[][];
};

/** Turn what the customer typed into words to look for. `partial`: they're still typing (autocomplete). */
export function understandQuery(
  raw: string,
  vocab: Vocabulary,
  opts: { partial?: boolean; correct?: boolean; synonyms?: Synonyms } = {},
): Understood {
  const synonyms = opts.synonyms ?? SEARCH_SYNONYMS;
  const normalized = normalizeText(raw);
  const typed = tokenize(normalized);
  const stillTyping = !!opts.partial && !/\s$/.test(raw); // a trailing space means the last word is finished
  const words = typed.map((w, i) => (opts.correct === false ? w : correctWord(w, vocab, stillTyping && i === typed.length - 1, synonyms)));
  const groups = words.map((w) => [...new Set([w, ...((Object.hasOwn(synonyms, w) && synonyms[w]) || [])])]);
  return { normalized, words, corrected: words.some((w, i) => w !== typed[i]), groups };
}

/**
 * How a logged search should be shown to others (D-084): spelling fixed, and synonyms that are only
 * misspellings of a shop word replaced ("bagpack" → "backpack", "duffle" → "duffel"). A word the shop itself
 * uses ("kids") is never changed. Popular searches are shown this way and merged when they become equal.
 */
export function canonicalQuery(raw: string, vocab: Vocabulary, synonyms: Synonyms = SEARCH_SYNONYMS): string {
  return understandQuery(raw, vocab, { synonyms })
    .words.map((w) => {
      const to = Object.hasOwn(synonyms, w) ? synonyms[w][0] : undefined;
      return to && !vocab.has(w) && vocab.has(to) && editDistance(w, to, 2) <= 2 ? to : w;
    })
    .join(" ");
}

const LEXEME = /^[a-z0-9]+(?:\.[0-9]+)?$/;

/**
 * A Postgres `to_tsquery('english', …)` string: "(rucksack:* | backpack:*) & black:*". `any` joins the words
 * with OR (used when no product has all of them). Only [a-z0-9.] reaches the query, so it can't be malformed.
 */
export function toTsQuery(groups: string[][], any = false): string {
  const parts = groups
    .map((alts) => alts.filter((a) => LEXEME.test(a)).map((a) => (a.length >= 3 && !/^\d/.test(a) ? `${a}:*` : a)))
    .filter((alts) => alts.length)
    .map((alts) => (alts.length === 1 ? alts[0] : `(${alts.join(" | ")})`));
  return parts.join(any ? " | " : " & ");
}

/** "Steel Bottles" → "steel bottle", "Laptop Bags" → "laptop bag". */
export function singular(name: string): string {
  const words = normalizeText(name).split(" ");
  const last = words.pop() ?? "";
  const one = last.endsWith("ies") ? `${last.slice(0, -3)}y` : last.endsWith("s") && !last.endsWith("ss") ? last.slice(0, -1) : last;
  return [...words, one].join(" ");
}

export type PhraseSource = { color: string | null; material: string | null; brand: string; category: string };

/**
 * Searches worth suggesting, built from the catalogue itself (there are no search logs yet; D-083):
 * each category ("steel bottle"), colour + category ("black backpack"), material + category ("leather tote")
 * and brand. Sizes are left out (they crowd the list; typing "1l" still finds the products). Value = how many
 * products the phrase describes.
 */
export function buildPhrases(products: PhraseSource[], defaultBrand: string): Map<string, number> {
  const phrases = new Map<string, number>();
  const add = (p: string) => p && phrases.set(p, (phrases.get(p) ?? 0) + 1);
  for (const p of products) {
    const kind = singular(p.category);
    const kindWords = new Set(kind.split(" "));
    add(kind);
    if (p.color) add(`${normalizeText(p.color)} ${kind}`);
    if (p.material) {
      const m = normalizeText(p.material);
      if (!m.split(" ").some((w) => kindWords.has(w))) add(`${m} ${kind}`);
    }
    if (p.brand && p.brand !== defaultBrand) add(normalizeText(p.brand));
  }
  return phrases;
}

/** True when `alt` matches `word`: the start of it, or the same word with a plural ending. */
const wordMatches = (alt: string, word: string) => word.startsWith(alt) || (alt.startsWith(word) && alt.length - word.length <= 2);

/** Every group has a word in `text` that it matches. */
export function matchesAllGroups(text: string, groups: string[][]): boolean {
  const words = text.split(" ");
  return groups.every((alts) => alts.some((a) => words.some((w) => wordMatches(a, w))));
}

/** Up to `limit` phrases matching the query: those starting with what was typed first, then the most common. */
export function suggestPhrases(phrases: Map<string, number>, q: Understood, limit = 4): string[] {
  if (!q.groups.length) return [];
  const typed = q.words.join(" ");
  return [...phrases]
    .filter(([p]) => matchesAllGroups(p, q.groups))
    .sort(([a, na], [b, nb]) => Number(!a.startsWith(typed)) - Number(!b.startsWith(typed)) || nb - na || a.length - b.length)
    .slice(0, limit)
    .map(([p]) => p);
}
