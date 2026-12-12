/**
 * `npm run test:e2e`: browser tests of the real flows (plan P3.2), on a phone-sized screen.
 * - Database: its own throwaway Postgres (`prisma dev -n tbs-e2e`, or E2E_DATABASE_URL in CI), migrated and
 *   loaded with the sample catalog on every run. Your dev data is never touched.
 * - Server: its own Next.js server on port 3200 with the test gateway and on-screen codes, built into
 *   .next-e2e so it can run next to your dev server (playwright.config.ts starts it).
 * Extra arguments go to Playwright (e.g. `npm run test:e2e -- --headed`).
 */
import { execFileSync, spawnSync } from "node:child_process";
import { rmSync } from "node:fs";

let url = process.env.E2E_DATABASE_URL;
if (!url) {
  const out = execFileSync("npx", ["prisma", "dev", "-n", "tbs-e2e", "--detach"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  url = out.match(/postgres(ql)?:\/\/\S+/)?.[0];
  if (!url) {
    console.error("Couldn't start the E2E database (npx prisma dev -n tbs-e2e --detach).");
    process.exit(1);
  }
}
const host = new URL(url).hostname;
if (!["localhost", "127.0.0.1"].includes(host) && process.env.CI !== "true") {
  console.error(`Refusing to run: ${host} isn't a local database. The E2E run wipes and reseeds it.`);
  process.exit(1);
}
// prisma dev (PGlite): one connection, no prepared statements (see scripts/test-db.mjs).
const appUrl = process.env.E2E_DATABASE_URL ? url : url + (url.includes("?") ? "&" : "?") + "connection_limit=1&pgbouncer=true";

const env = { ...process.env, DATABASE_URL: appUrl, DATABASE_URL_UNPOOLED: url, E2E_DATABASE_URL: appUrl, SEED_REVIEWS: "false" };
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { stdio: "inherit", env });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
run("npx", ["prisma", "migrate", "deploy"]);
run("npx", ["tsx", "--env-file-if-exists=.env", "prisma/seed.ts"]);
run("npx", ["tsx", "--env-file-if-exists=.env", "e2e/setup-db.ts"]);
// The store caches catalog data on disk (D-078); entries from an earlier run point at products the reseed replaced.
for (const dir of [".next-e2e/cache/fetch-cache", ".next-e2e/dev/cache/fetch-cache"]) rmSync(dir, { recursive: true, force: true });
run("npx", ["playwright", "test", ...process.argv.slice(2)]);
