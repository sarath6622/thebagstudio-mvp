/**
 * Database + settings for preview deployments (branch / pull request builds of the staging project; plan P3.4, D-076).
 * Previews share one Neon branch named "preview": an instant copy of the staging database, so they have the
 * staging catalog, customers and orders to click through. Their own migrations apply only to that copy.
 *
 *   npm run preview-db -- setup    create the "preview" branch (if missing) and set every Preview variable in Vercel
 *   npm run preview-db -- reset    throw away the preview copy and take a fresh one from staging
 *   npm run preview-db -- status   show the branch
 *
 * Needs in .env: NEON_API_KEY (Neon console → Account settings → API keys) and NEON_DATABASE_URL (staging's pooled
 * URL, used to find the project and branch). Vercel CLI signed in and the folder linked (.vercel/).
 *
 * After every copy the script clears what's tied to staging's AUTH_SECRET (previews have their own): admins'
 * authenticator setups and backup codes (they set two-step login up again on the preview), sessions and login codes.
 */
import { execFileSync } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const API = "https://console.neon.tech/api/v2";
const BRANCH = "preview";
const cmd = process.argv[2] ?? "status";

const key = process.env.NEON_API_KEY;
const stagingUrl = process.env.NEON_DATABASE_URL;
if (!key || !stagingUrl) {
  console.error("Set NEON_API_KEY and NEON_DATABASE_URL in .env first (see the top of scripts/preview-db.mjs).");
  process.exit(1);
}

async function neon(path, init = {}) {
  const res = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${key}`, Accept: "application/json", "Content-Type": "application/json", ...init.headers } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Neon ${init.method ?? "GET"} ${path}: ${res.status} ${body.message ?? ""}`);
  return body;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Staging's project and branch, found from the endpoint in NEON_DATABASE_URL (ep-xxx[-pooler].region…). */
async function findStaging() {
  const u = new URL(stagingUrl);
  const endpointId = u.hostname.split(".")[0].replace(/-pooler$/, "");
  const db = { database: decodeURIComponent(u.pathname.slice(1)), role: decodeURIComponent(u.username) };
  // A project-scoped API key (the safer kind) can't list projects: use NEON_PROJECT_ID, or the project the key names.
  let projectIds = process.env.NEON_PROJECT_ID ? [process.env.NEON_PROJECT_ID] : null;
  if (!projectIds) {
    try {
      projectIds = [];
      const orgs = (await neon("/users/me/organizations")).organizations ?? [];
      for (const scope of [null, ...orgs.map((o) => o.id)]) {
        const { projects = [] } = await neon(`/projects?limit=100${scope ? `&org_id=${scope}` : ""}`).catch(() => ({}));
        projectIds.push(...projects.map((p) => p.id));
      }
    } catch (e) {
      const scoped = String(e.message).match(/subject_project_id:\\?"?([a-z0-9-]+)/)?.[1];
      if (!scoped) throw e;
      projectIds = [scoped];
    }
    if (!projectIds.length) {
      const scoped = await neon("/projects?limit=1").catch((e) => String(e.message).match(/subject_project_id:\\?"?([a-z0-9-]+)/)?.[1]);
      if (typeof scoped === "string") projectIds = [scoped];
    }
  }
  for (const id of projectIds) {
    const { project } = await neon(`/projects/${id}`);
    const { endpoints = [] } = await neon(`/projects/${id}/endpoints`);
    const ep = endpoints.find((e) => e.id === endpointId);
    if (ep) return { project, parentBranchId: ep.branch_id, ...db };
  }
  throw new Error(`No Neon project with endpoint ${endpointId} is visible to this API key.`);
}

async function findBranch(projectId) {
  const { branches = [] } = await neon(`/projects/${projectId}/branches`);
  return branches.find((b) => b.name === BRANCH) ?? null;
}

async function waitForOperations(projectId, operations = []) {
  for (const op of operations) {
    for (let i = 0; i < 60; i++) {
      const { operation } = await neon(`/projects/${projectId}/operations/${op.id}`);
      if (["finished", "skipped"].includes(operation.status)) break;
      if (["failed", "error", "cancelled"].includes(operation.status)) throw new Error(`Neon operation ${operation.action} ${operation.status}`);
      await sleep(2000);
    }
  }
}

async function connectionUris(projectId, branchId, database, role) {
  const q = (pooled) => `/projects/${projectId}/connection_uri?branch_id=${branchId}&database_name=${encodeURIComponent(database)}&role_name=${encodeURIComponent(role)}&pooled=${pooled}`;
  const [{ uri: pooled }, { uri: direct }] = await Promise.all([neon(q(true)), neon(q(false))]);
  return { pooled, direct };
}

/** Clear what staging's AUTH_SECRET protects, so the preview (own secret) starts clean. */
function scrub(directUrl) {
  const sql = `
    UPDATE "User" SET "totpSecret" = NULL, "totpEnabledAt" = NULL, "totpLastStep" = NULL, "totpFailures" = 0, "totpLockedUntil" = NULL;
    DELETE FROM "BackupCode";
    DELETE FROM "Session";
    DELETE FROM "OtpCode";
    DELETE FROM "RateLimit";`;
  for (let i = 0; ; i++) {
    try {
      execFileSync("npx", ["prisma", "db", "execute", "--url", directUrl, "--stdin"], { input: sql, stdio: ["pipe", "ignore", "pipe"], env: { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: "1" } });
      return;
    } catch (e) {
      if (i >= 10) throw new Error(`Couldn't clean the preview database: ${String(e.stderr ?? e.message).split("\n").find(Boolean)}`);
      execFileSync("sleep", ["3"]); // a new compute can take a few seconds to accept connections
    }
  }
}

function vercelEnv(name, value, { sensitive = true } = {}) {
  execFileSync("npx", ["vercel", "env", "add", name, "preview", "--force", sensitive ? "--sensitive" : "--no-sensitive"], { input: value, stdio: ["pipe", "ignore", "pipe"] });
  console.log(`  Vercel Preview: ${name} set${sensitive ? " (secret)" : ` = ${value}`}`);
}

const staging = await findStaging();
console.log(`Neon project: ${staging.project.name} (${staging.project.id}); staging branch ${staging.parentBranchId}`);
let branch = await findBranch(staging.project.id);

if (cmd === "status") {
  console.log(branch ? `Preview branch: ${branch.id}, created ${branch.created_at}, from ${branch.parent_id === staging.parentBranchId ? "staging" : branch.parent_id}` : "No preview branch yet: run `npm run preview-db -- setup`.");
  process.exit(0);
}

if (cmd === "setup") {
  if (!branch) {
    const created = await neon(`/projects/${staging.project.id}/branches`, {
      method: "POST",
      body: JSON.stringify({ branch: { name: BRANCH, parent_id: staging.parentBranchId }, endpoints: [{ type: "read_write" }] }),
    });
    await waitForOperations(staging.project.id, created.operations);
    branch = created.branch;
    console.log(`Created Neon branch "${BRANCH}" (${branch.id}) from staging.`);
  } else {
    console.log(`Neon branch "${BRANCH}" exists (${branch.id}); keeping its data (use reset for a fresh copy).`);
  }
  const { pooled, direct } = await connectionUris(staging.project.id, branch.id, staging.database, staging.role);
  scrub(direct);
  console.log("Cleared authenticator setups, backup codes, sessions and login codes on the preview copy.");

  const pin = String(randomInt(100000, 1000000));
  vercelEnv("DATABASE_URL", pooled);
  vercelEnv("DATABASE_URL_UNPOOLED", direct);
  vercelEnv("AUTH_SECRET", randomBytes(32).toString("hex"));
  vercelEnv("ADMIN_DEMO_PIN", pin);
  vercelEnv("APP_ENV", "preview", { sensitive: false });
  vercelEnv("OTP_DEV_MODE", "true", { sensitive: false });
  vercelEnv("SMS_PROVIDER", "console", { sensitive: false });
  vercelEnv("PAYMENT_PROVIDER", "dummy", { sensitive: false });
  // Vercel keeps it secret (can't be read back): keep a copy in .env.local (gitignored) for the owner.
  const envLocal = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
  const line = `PREVIEW_ADMIN_DEMO_PIN=${pin}`;
  writeFileSync(".env.local", /^PREVIEW_ADMIN_DEMO_PIN=.*$/m.test(envLocal) ? envLocal.replace(/^PREVIEW_ADMIN_DEMO_PIN=.*$/m, line) : envLocal.replace(/\n?$/, "\n") + line + "\n");
  console.log("\nPreview admin PIN saved in .env.local as PREVIEW_ADMIN_DEMO_PIN.");
  console.log("Admins log in on a preview with their phone, this PIN, then set up two-step login again.");
  console.log("New preview deployments pick these up; redeploy an existing one to use them.");
  process.exit(0);
}

if (cmd === "reset") {
  if (!branch) throw new Error("No preview branch yet: run `npm run preview-db -- setup`.");
  const restored = await neon(`/projects/${staging.project.id}/branches/${branch.id}/restore`, {
    method: "POST",
    body: JSON.stringify({ source_branch_id: staging.parentBranchId }),
  });
  await waitForOperations(staging.project.id, restored.operations);
  const { direct } = await connectionUris(staging.project.id, branch.id, staging.database, staging.role);
  scrub(direct);
  console.log(`Preview branch reset to a fresh copy of staging and cleaned. Redeploy a preview to apply its migrations.`);
  process.exit(0);
}

console.error(`Unknown command "${cmd}". Use setup, reset or status.`);
process.exit(2);
