/**
 * `npm run ci`: the whole CI pipeline on this machine (plan P3.3, D-075). No GitHub runners are used.
 *
 *   npm run ci                  check the working tree (what the pre-push hook runs before a push to main)
 *   npm run ci -- --quick       skip the browser tests (a fast check while working; not enough for a push)
 *   npm run ci -- --pr 12       check pull request #12 (e.g. a Dependabot update) in a separate clean copy,
 *                               then mark its commit green/red on GitHub ("local-ci") so the PR page shows it
 *   npm run ci -- --status SHA  also mark that commit on GitHub (the hook passes the commit being pushed)
 *
 * Steps (stops at the first failure): prisma validate → typecheck → lint → unit tests → npm audit (high+)
 * → migrations replayed into an empty database must match schema.prisma (D-066) → integration tests (real
 * Postgres) → E2E on a production build with the CSP enforced. Every database is a throwaway `prisma dev`
 * server (tbs-drift, tbs-test, tbs-e2e); your dev data and a running `npm run dev` are never touched.
 * Set TEST_DATABASE_URL (+ CI=true) to run the integration tests on a real Postgres, e.g. a Docker container,
 * for real concurrency in the race tests.
 */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const quick = flag("--quick");
const pr = value("--pr");
let statusSha = value("--status");
if (quick && (statusSha || pr)) {
  console.error("--quick skips the browser tests, so it can't mark a commit or PR as passed. Drop --quick.");
  process.exit(2);
}

const sh = (cmd, a, opts = {}) => execFileSync(cmd, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...opts }).trim();
const repoRoot = sh("git", ["rev-parse", "--show-toplevel"]);
let cwd = repoRoot;
let worktree = null;

// Settings a clean copy has no .env for. Throwaway values: every database below is local and temporary.
const env = {
  ...process.env,
  DATABASE_URL: process.env.DATABASE_URL || "postgresql://ci:ci@localhost:5432/ci",
  DATABASE_URL_UNPOOLED: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || "postgresql://ci:ci@localhost:5432/ci",
  AUTH_SECRET: process.env.AUTH_SECRET || "local-ci-only-not-a-real-secret-0123456789",
  NEXT_TELEMETRY_DISABLED: "1",
  PRISMA_HIDE_UPDATE_MESSAGE: "1",
};

/** GitHub commit status "local-ci" (shown on the commit and on any PR containing it). Never fails the run. */
function markCommit(sha, state, description) {
  const repo = sh("gh", ["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"], { cwd: repoRoot });
  sh("gh", ["api", `repos/${repo}/statuses/${sha}`, "-f", `state=${state}`, "-f", "context=local-ci", "-f", `description=${description.slice(0, 140)}`], { cwd: repoRoot });
}

function postStatus(state, description) {
  if (!statusSha) return;
  // From the pre-push hook the commit isn't on GitHub yet (it's pushed after this script). A failed run stops the
  // push, so there's nothing to mark; a passed one is marked by a background job once the commit arrives.
  if (!pr) {
    if (state !== "success") return;
    spawn(process.execPath, [new URL(import.meta.url).pathname, "--mark-when-pushed", statusSha, description], { cwd: repoRoot, detached: true, stdio: "ignore" }).unref();
    console.log(`\nGitHub: ${statusSha.slice(0, 7)} will be marked "success" (local-ci) once the push arrives.`);
    return;
  }
  try {
    markCommit(statusSha, state, description);
    console.log(`\nGitHub: marked ${statusSha.slice(0, 7)} "${state}" (local-ci).`);
  } catch (e) {
    console.log(`\n(Couldn't mark the commit on GitHub: ${String(e.message).split("\n")[0]}. The result above still stands.)`);
  }
}

// Background job started by postStatus: wait (up to 5 min) for the pushed commit to exist on GitHub, then mark it.
if (args[0] === "--mark-when-pushed") {
  const [, sha, description] = args;
  const repo = sh("gh", ["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"], { cwd: repoRoot });
  for (let i = 0; i < 60; i++) {
    try {
      sh("gh", ["api", `repos/${repo}/commits/${sha}`, "--jq", ".sha"], { cwd: repoRoot });
      markCommit(sha, "success", description);
      process.exit(0);
    } catch {
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  process.exit(1);
}

function cleanup() {
  if (!worktree) return;
  try {
    sh("git", ["worktree", "remove", "--force", worktree], { cwd: repoRoot });
  } catch {
    console.log(`(Left the PR copy at ${worktree}; remove it with: git worktree remove --force ${worktree})`);
  }
}

const results = [];
function step(name, cmd, a, extraEnv = {}) {
  console.log(`\n━━ ${name} ━━`);
  const t = Date.now();
  const r = spawnSync(cmd, a, { cwd, stdio: "inherit", env: { ...env, ...extraEnv } });
  const secs = ((Date.now() - t) / 1000).toFixed(0);
  results.push({ name, ok: r.status === 0, secs });
  if (r.status !== 0) {
    summary();
    console.error(`\n✗ CI failed at: ${name}`);
    postStatus("failure", `Failed: ${name}`);
    cleanup();
    process.exit(r.status ?? 1);
  }
}

function summary() {
  console.log("\n━━ Summary ━━");
  for (const r of results) console.log(`${r.ok ? "✓" : "✗"} ${r.name.padEnd(48)} ${r.secs}s`);
}

/** A fresh empty database for the drift check (prisma dev "tbs-drift", recreated every run). */
function freshDriftDb() {
  const q = { cwd, env, stdio: ["ignore", "pipe", "ignore"] };
  try { execFileSync("npx", ["prisma", "dev", "stop", "tbs-drift"], q); } catch {}
  try { execFileSync("npx", ["prisma", "dev", "rm", "tbs-drift"], q); } catch {}
  const out = execFileSync("npx", ["prisma", "dev", "-n", "tbs-drift", "--detach"], { ...q, encoding: "utf8" });
  const url = out.match(/postgres(ql)?:\/\/\S+/)?.[0];
  if (!url) throw new Error("Couldn't start the drift-check database (npx prisma dev -n tbs-drift --detach).");
  return url;
}

// ── Pull request: check it out into a separate clean copy ──
if (pr) {
  if (!/^\d+$/.test(pr)) {
    console.error("Usage: npm run ci -- --pr <number>");
    process.exit(2);
  }
  const info = JSON.parse(sh("gh", ["pr", "view", pr, "--json", "headRefOid,title,headRefName"], { cwd: repoRoot }));
  console.log(`PR #${pr}: ${info.title} (${info.headRefName} @ ${info.headRefOid.slice(0, 7)})`);
  sh("git", ["fetch", "--quiet", "origin", `pull/${pr}/head`], { cwd: repoRoot });
  worktree = mkdtempSync(join(tmpdir(), `tbs-ci-pr${pr}-`));
  sh("git", ["worktree", "add", "--detach", worktree, info.headRefOid], { cwd: repoRoot });
  cwd = worktree;
  statusSha = info.headRefOid;
  postStatus("pending", "Running npm run ci on the owner's machine");
  step("Install (npm ci)", "npm", ["ci", "--no-audit", "--no-fund"]);
} else {
  // Only the committed code is pushed: refuse to test edits that aren't in it (docs/notes excepted).
  const dirty = sh("git", ["status", "--porcelain"]).split("\n").filter((l) => l && !/\.md"?$/.test(l));
  if (dirty.length && statusSha) {
    console.error("Uncommitted changes would be tested instead of what's being pushed:\n" + dirty.join("\n") + "\nCommit or stash them, then push again.");
    process.exit(1);
  }
  if (dirty.length) console.log(`Note: testing the working tree, including ${dirty.length} uncommitted change(s).`);
  postStatus("pending", "Running npm run ci on the owner's machine");
}

step("Prisma schema is valid", "npx", ["prisma", "validate"]);
step("Typecheck", "npx", ["tsc", "--noEmit"]);
step("Lint (errors only; `npm run lint` shows warnings)", "npx", ["eslint", "--quiet", "."]);
step("Unit tests", "npm", ["test"]);
step("No high or critical advisories (npm audit)", "npm", ["audit", "--audit-level=high"]);

console.log("\n━━ Fresh database for the migration check ━━");
const driftUrl = freshDriftDb();
const driftEnv = { DATABASE_URL: driftUrl, DATABASE_URL_UNPOOLED: driftUrl };
step("Apply every migration to an empty database", "npx", ["prisma", "migrate", "deploy"], driftEnv);
step("Migrations match schema.prisma (no drift)", "npx", ["prisma", "migrate", "diff", "--from-url", driftUrl, "--to-schema-datamodel", "prisma/schema.prisma", "--exit-code"], driftEnv);

step("Integration tests (Postgres)", "npm", ["run", "test:db"]);
if (!quick) step("E2E on a production build", "npm", ["run", "test:e2e"], { E2E_SERVER: "prod" });

summary();
console.log(quick ? "\n✓ Quick checks passed (browser tests skipped: run `npm run ci` before pushing)." : "\n✓ CI passed.");
if (!quick) postStatus("success", `All checks passed (${results.length} steps)`);
cleanup();
