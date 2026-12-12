/**
 * `npm run test:db`: integration tests against a real Postgres (plan P3.2). Never touches your dev data.
 * - Locally: starts (or reuses) a separate `prisma dev` server named "tbs-test", applies every migration to it,
 *   then runs the `*.db.test.ts` files. The tests wipe that database between cases.
 * - CI (P3.3): set TEST_DATABASE_URL to a throwaway Postgres (e.g. a service container) and it's used instead.
 * Refuses any database that isn't on localhost / 127.0.0.1 unless CI=true, so it can't wipe QA or production.
 */
import { execFileSync, spawnSync } from "node:child_process";

let url = process.env.TEST_DATABASE_URL;
if (!url) {
  const out = execFileSync("npx", ["prisma", "dev", "-n", "tbs-test", "--detach"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  url = out.match(/postgres(ql)?:\/\/\S+/)?.[0];
  if (!url) {
    console.error("Couldn't start the test database (npx prisma dev -n tbs-test --detach).");
    process.exit(1);
  }
}
// prisma dev (PGlite) takes one connection at a time: connection_limit=1 gives the app a one-connection pool
// (lib/db-config.ts); pgbouncer=true is for scripts still on Prisma's own engine (no prepared statements).
// Migrations use the plain URL (DATABASE_URL_UNPOOLED is the schema's directUrl).
const local = !process.env.TEST_DATABASE_URL;
const appUrl = local ? url + (url.includes("?") ? "&" : "?") + "connection_limit=1&pgbouncer=true" : url;
const host = new URL(url).hostname;
if (!["localhost", "127.0.0.1"].includes(host) && process.env.CI !== "true") {
  console.error(`Refusing to run: ${host} isn't a local database. These tests delete every row.`);
  process.exit(1);
}

const env = { ...process.env, DATABASE_URL: appUrl, DATABASE_URL_UNPOOLED: url, TEST_DATABASE: "1" };
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { stdio: "inherit", env });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
run("npx", ["prisma", "migrate", "deploy"]);
run("npx", ["vitest", "run", "-c", "vitest.db.config.ts", ...process.argv.slice(2)]);
