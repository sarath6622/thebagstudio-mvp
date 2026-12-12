/**
 * Runs on `npm install` (package.json "prepare"): points git at the repo's hooks folder, so the local CI
 * gate in .githooks/pre-push runs before every push to main (plan P3.3, D-075). Does nothing on Vercel/CI
 * or outside a git checkout, and never fails the install.
 */
import { execFileSync } from "node:child_process";

if (process.env.VERCEL || process.env.CI) process.exit(0);
try {
  execFileSync("git", ["rev-parse", "--is-inside-work-tree"], { stdio: "ignore" });
  const current = (() => { try { return execFileSync("git", ["config", "--get", "core.hooksPath"], { encoding: "utf8" }).trim(); } catch { return ""; } })();
  if (current !== ".githooks") {
    execFileSync("git", ["config", "core.hooksPath", ".githooks"], { stdio: "ignore" });
    console.log("git hooks: .githooks (the pre-push hook runs `npm run ci` before pushing to main)");
  }
} catch {
  // not a git checkout (e.g. a tarball install): nothing to do
}
