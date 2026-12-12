import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

/**
 * D-078: store pages read catalog data from Next's data cache (lib/storefront.ts). Two easy mistakes switch it
 * off without any test failing, so this scans the source for them:
 * - `revalidatePath("/", "layout")` marks every cached entry stale on every page: one add-to-cart would make the
 *   whole store reload from the database. Customer actions use refresh(); admin catalog changes use
 *   catalogChanged()/reviewsChanged().
 * - `export const dynamic = "force-dynamic"` on a store page makes unstable_cache skip the cache entirely.
 * Also: cached store data must never carry phones or whole user rows.
 */

const SRC = path.join(__dirname, "..");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name) ? [p] : [];
  });
}

/** Source without // and /* comments, so documentation may name the forbidden patterns. */
const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const all = files(SRC).map((p) => ({ rel: path.relative(SRC, p), src: code(readFileSync(p, "utf8")) }));

describe("the store's data cache stays on", () => {
  it("nothing revalidates the whole site", () => {
    const bad = all.filter(({ src }) => /revalidatePath\(\s*["']\/["']\s*,\s*["']layout["']\s*\)/.test(src)).map((f) => f.rel);
    expect(bad).toEqual([]);
  });

  it("no store page forces dynamic rendering (it would bypass the cache)", () => {
    const bad = all
      .filter(({ rel }) => rel.startsWith("app/") && !rel.startsWith("app/admin/") && !rel.startsWith("app/api/"))
      .filter(({ src }) => /export\s+const\s+dynamic\s*=\s*["']force-dynamic["']/.test(src))
      .map((f) => f.rel);
    expect(bad).toEqual([]);
  });

  it("cached store data never selects phones or whole user rows", () => {
    const store = all.find((f) => f.rel === "lib/storefront.ts")!.src;
    expect(store).not.toMatch(/phone/);
    expect(store).not.toMatch(/user:\s*true/);
  });
});
