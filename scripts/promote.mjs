/**
 * `npm run promote`: release what's on staging to the live store (plan P3.4, D-076).
 * The live store is its own Vercel project that deploys the `production` branch; staging deploys `main`.
 * Promoting = fast-forwarding `production` to a commit that:
 *   1. is on main (so it went through the pre-push CI gate and staging),
 *   2. has GitHub status local-ci = success (npm run ci passed for exactly this commit),
 *   3. has the Vercel status = success (staging built and deployed it), and
 *   4. is ahead of what's live (fast-forward only: production never goes backwards or sideways).
 *
 *   npm run promote                 promote origin/main's latest commit (asks before pushing)
 *   npm run promote -- <sha>        promote an older commit from main
 *   npm run promote -- --dry-run    run the checks only
 *   node scripts/promote.mjs --check <sha>   checks only, no prompt (the pre-push hook uses this for `production`)
 * Check staging by hand (the changed flows, a Razorpay test payment) before saying yes.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";

const args = process.argv.slice(2);
const checkOnly = args.includes("--check");
const dryRun = args.includes("--dry-run");
const yes = args.includes("--yes");
const shaArg = args.find((a) => !a.startsWith("--"));

const git = (...a) => execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const ok = (fn) => { try { fn(); return true; } catch { return false; } };
const fail = (msg) => { console.error(`✗ ${msg}`); process.exit(1); };

git("fetch", "--quiet", "origin");
const sha = git("rev-parse", "--verify", `${shaArg ?? "origin/main"}^{commit}`);
const short = sha.slice(0, 7);
const subject = git("log", "-1", "--format=%s", sha);
console.log(`Commit ${short}: ${subject}`);

// 1. On main
if (!ok(() => git("merge-base", "--is-ancestor", sha, "origin/main"))) fail(`${short} isn't on origin/main. Only commits that went through main (CI + staging) can go live.`);

// 2 + 3. Statuses on GitHub
let statuses = {};
try {
  const repo = execFileSync("gh", ["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"], { encoding: "utf8" }).trim();
  const out = execFileSync("gh", ["api", `repos/${repo}/commits/${sha}/status`, "--jq", ".statuses[] | [.context, .state] | @tsv"], { encoding: "utf8" });
  for (const line of out.trim().split("\n").filter(Boolean)) {
    const [context, state] = line.split("\t");
    statuses[context] ??= state; // newest first
  }
} catch (e) {
  fail(`Couldn't read the commit's checks from GitHub (gh): ${String(e.message).split("\n")[0]}`);
}
if (statuses["local-ci"] !== "success") fail(`local-ci is "${statuses["local-ci"] ?? "missing"}" for ${short}. Run the CI for it first (it runs when pushing main; or check out the commit and \`npm run ci -- --status ${sha}\`).`);
const vercel = Object.entries(statuses).find(([c]) => /^vercel/i.test(c));
if (!vercel || vercel[1] !== "success") fail(`Staging hasn't deployed ${short} successfully (Vercel status: "${vercel?.[1] ?? "missing"}"). Wait for the deploy, then check it on staging.`);
console.log(`✓ on main · ✓ local-ci · ✓ deployed to staging (${vercel[0]})`);

// 4. Fast-forward only
const hasProd = ok(() => git("rev-parse", "--verify", "--quiet", "refs/remotes/origin/production"));
if (hasProd) {
  const live = git("rev-parse", "refs/remotes/origin/production");
  if (live === sha) { console.log(`Already live: production is at ${short}.`); process.exit(0); }
  if (!ok(() => git("merge-base", "--is-ancestor", live, sha))) fail(`production (${live.slice(0, 7)}) isn't an ancestor of ${short}: promoting would drop or rewrite live commits.`);
  const count = git("rev-list", "--count", `${live}..${sha}`);
  console.log(`\nGoing live: ${count} commit(s) since ${live.slice(0, 7)}:`);
  console.log(git("log", "--format=  %h %s", `${live}..${sha}`));
} else {
  console.log("\nNo production branch yet: this creates it (the live store's Vercel project deploys it).");
}

if (checkOnly || dryRun) { console.log(dryRun ? "\nDry run: nothing pushed." : ""); process.exit(0); }

if (!yes) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question(`\nPush ${short} to production (the live store deploys it)? Type "yes": `)).trim();
  rl.close();
  if (answer !== "yes") fail("Not promoted.");
}
const r = spawnSync("git", ["push", "origin", `${sha}:refs/heads/production`], { stdio: "inherit" });
if (r.status !== 0) fail("git push failed.");
console.log(`\n✓ production → ${short}. Watch the live store's deploy in Vercel, then check the live site.`);
