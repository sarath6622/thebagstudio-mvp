/**
 * The issue framework: turns problems into GitHub issues that someone else (or their Claude) can reproduce
 * and fix without asking. Every issue has: what's wrong, where, exact reproduction (a command and steps by
 * hand), what should happen, screenshots, and a hidden fingerprint so the same problem is never filed twice.
 *
 *   npx tsx scripts/issues.ts journeys            dry run: what the last journey run would file
 *   npx tsx scripts/issues.ts journeys --create   file them (uploads screenshots, skips ones already filed)
 *       --min medium        only medium and high          --only <fp,fp>   only these fingerprints
 *       --preview <fp>      print the full issue for one finding, without filing
 *   npx tsx scripts/issues.ts file --title "…" --body-file body.md [--shot a.png]… [--label x]… [--fingerprint id]… [--create]
 *                                                 one issue written by hand or by the report-issue skill
 *
 * Screenshots go to the `issue-assets` branch (an orphan branch holding only images, never merged) and are
 * linked from the issue: the GitHub CLI can't attach files. The repo is public, so issues and screenshots are
 * public too: only ever use local test data (journey runs use synthetic customers), never staging or real people.
 * Runs as the signed-in `gh` user. Labels are created on first use.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import sharp from "sharp";
import { JOURNEYS, stepById } from "../e2e/journeys/map";
import { pathPattern as pathPatternOf, type FindingGroup, type RunResults } from "../e2e/journeys/results";

const ASSETS_BRANCH = "issue-assets";
const MARKER = (fp: string) => `<!-- issue-fingerprint: ${fp} -->`;
const SCREEN_SIZE: Record<string, string> = { phone: "390×844 (iPhone 13)", tablet: "768×1024 (iPad Mini)", desktop: "1440×900" };

// ── gh helpers ───────────────────────────────────────────────────────────────────────────────────────────
const gh = (args: string[], input?: string) => execFileSync("gh", args, { encoding: "utf8", input, stdio: ["pipe", "pipe", "pipe"], maxBuffer: 64 << 20 });
const repo = () => gh(["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"]).trim();

function apiJson(method: string, path: string, body?: unknown) {
  const dir = mkdtempSync(join(tmpdir(), "issues-"));
  const file = join(dir, "body.json");
  writeFileSync(file, JSON.stringify(body ?? {}));
  return JSON.parse(gh(["api", "-X", method, path, "--input", file]) || "{}");
}

function ensureAssetsBranch(r: string) {
  try {
    gh(["api", `repos/${r}/git/ref/heads/${ASSETS_BRANCH}`]);
    return;
  } catch {}
  // An orphan branch: no shared history with main, so it can never be merged by accident.
  const blob = apiJson("POST", `repos/${r}/git/blobs`, {
    content: "Screenshots linked from GitHub issues (scripts/issues.ts). Not code; never merge this branch.\n",
    encoding: "utf-8",
  });
  const tree = apiJson("POST", `repos/${r}/git/trees`, { tree: [{ path: "README.md", mode: "100644", type: "blob", sha: blob.sha }] });
  const commit = apiJson("POST", `repos/${r}/git/commits`, { message: "Screenshots for issues", tree: tree.sha, parents: [] });
  apiJson("POST", `repos/${r}/git/refs`, { ref: `refs/heads/${ASSETS_BRANCH}`, sha: commit.sha });
}

/** Upload a screenshot (shrunk to ≤1200px wide) and return a URL that renders inside the issue. */
async function uploadShot(r: string, file: string, folder: string) {
  const img = sharp(readFileSync(file));
  const meta = await img.metadata();
  const png = await (meta.width && meta.width > 1200 ? img.resize({ width: 1200 }) : img).png({ compressionLevel: 9 }).toBuffer();
  const path = `${folder}/${Date.now().toString(36)}-${basename(file).replace(/[^\w.-]/g, "_")}`;
  apiJson("PUT", `repos/${r}/contents/${path}`, { message: `Screenshot for ${folder}`, content: png.toString("base64"), branch: ASSETS_BRANCH });
  return `https://raw.githubusercontent.com/${r}/${ASSETS_BRANCH}/${path}`;
}

const LABELS: Record<string, [color: string, description: string]> = {
  journey: ["5319e7", "Found by the journey suite (npm run test:journeys)"],
  bug: ["d73a4a", "Something isn't working"],
  "good first issue": ["7057ff", "Good for newcomers"],
  "severity: high": ["b60205", "Breaks a journey or shows an error"],
  "severity: medium": ["fbca04", "Clearly visible problem; the journey still works"],
  "severity: low": ["c5def5", "Polish: accessibility, small targets, iOS zoom"],
  "area: store": ["0e8a16", "Customer-facing shop"],
  "area: admin": ["1d76db", "Admin panel"],
  layout: ["f9d0c4", "Layout on some screen size"],
  accessibility: ["f143ab", "Barrier affecting people with disabilities"],
};
function ensureLabels(names: string[]) {
  const have = new Set(JSON.parse(gh(["label", "list", "--limit", "200", "--json", "name"])).map((l: { name: string }) => l.name));
  for (const n of names) {
    if (have.has(n)) continue;
    const [color, description] = LABELS[n] ?? ["ededed", ""];
    gh(["label", "create", n, "--color", color, "--description", description]);
  }
}

type Existing = { number: number; state: string; title: string; body: string; url: string };
function existingByFingerprint(): Map<string, Existing> {
  const list: Existing[] = JSON.parse(gh(["issue", "list", "--state", "all", "--limit", "1000", "--json", "number,state,title,body,url"]));
  const map = new Map<string, Existing>();
  for (const i of list) {
    for (const m of i.body.matchAll(/<!-- issue-fingerprint: (\S+) -->/g)) map.set(m[1], i); // one issue can cover several
  }
  return map;
}

/** File (or, for a known fingerprint, reopen/skip) one issue. Returns a line for the console. */
async function fileIssue(opts: { title: string; body: string; labels: string[]; shots: { label: string; file: string }[]; fingerprint?: string; create: boolean; existing: Map<string, Existing> }) {
  const prior = opts.fingerprint ? opts.existing.get(opts.fingerprint) : undefined;
  if (prior?.state === "OPEN") return `  already filed: #${prior.number} ${prior.title}`;
  if (!opts.create) return `  would ${prior ? `reopen #${prior.number}` : "file"}: ${opts.title}  [${opts.labels.join(", ")}]${opts.shots.length ? `  (${opts.shots.length} screenshot${opts.shots.length > 1 ? "s" : ""})` : ""}`;

  const r = repo();
  let shots = "";
  if (opts.shots.length) {
    ensureAssetsBranch(r);
    const folder = `issues/${new Date().toISOString().slice(0, 10)}/${opts.fingerprint ?? Date.now().toString(36)}`;
    for (const s of opts.shots) shots += `**${s.label}**\n\n<img src="${await uploadShot(r, s.file, folder)}" width="360">\n\n`;
  }
  const body = opts.body.replace("{{SCREENSHOTS}}", shots || "_No screenshot._") + (opts.fingerprint ? `\n\n${MARKER(opts.fingerprint)}\n` : "");
  if (prior) {
    gh(["issue", "reopen", String(prior.number)]);
    gh(["issue", "comment", String(prior.number), "--body-file", "-"], `This came back in a later run, so I've reopened it.\n\n${body}`);
    return `  reopened #${prior.number}: ${prior.url}`;
  }
  ensureLabels(opts.labels);
  const url = gh(["issue", "create", "--title", opts.title, "--body-file", "-", ...opts.labels.flatMap((l) => ["--label", l])], body).trim();
  return `  filed: ${url}`;
}

// ── journey findings → issues ────────────────────────────────────────────────────────────────────────────
const KIND_HELP: Record<string, { expect: string; hint: string }> = {
  "horizontal-scroll": { expect: "The page never scrolls sideways; everything fits the screen width.", hint: "Look for fixed widths, long unbroken text, `whitespace-nowrap`, or a missing `min-w-0` on a flex child. The selector names the element(s) sticking out." },
  "covered-control": { expect: "Every button and link can be reached: scrolled to the bottom, nothing is hidden under the bottom bar.", hint: "The page probably needs bottom padding as tall as the fixed bar (see the `md:hidden h-16` spacer in src/app/cart/page.tsx)." },
  "text-overflow": { expect: "Button text fits inside the button on every screen size.", hint: "Shorten the label on small screens, allow wrapping, or let the button grow." },
  "broken-image": { expect: "Every image loads.", hint: "Check the URL in the message: an upload missing on disk, a wrong path, or a CSP block (see lib/csp.ts)." },
  "small-tap-target": { expect: "Everything tappable is at least 24×24px (WCAG 2.5.8); 44×44 is better on phones.", hint: "Add padding or a min size (e.g. `size-10`), keeping the icon size the same." },
  "input-zoom": { expect: "Inputs use 16px text so iPhones don't zoom in when they're tapped (project rule: inputs ≥16px).", hint: "Use `text-[16px]` / the `.input` class." },
  "unlabelled-control": { expect: "Every button and link has a name screen readers can read out.", hint: "Add an `aria-label` describing what it does, or visible text." },
  "console-error": { expect: "No errors in the browser console.", hint: "Open DevTools → Console on that page; React warnings name the component." },
  "page-crash": { expect: "No uncaught errors in the page.", hint: "Open DevTools → Console; the stack trace shows the component." },
  "server-error": { expect: "The server answers without 5xx errors.", hint: "Look at the `npm run dev` terminal output for the stack trace of that request." },
  "missing-file": { expect: "Every file the page loads exists.", hint: "Check the path in the message." },
  "step-failed": { expect: "The step does what the journey map says (see “Expected” below).", hint: "Run the command below with `--headed` to watch it, or open the trace in test-results/journeys." },
  "test-failed": { expect: "The journey runs from start to finish.", hint: "Run the command below with `--headed`." },
};
const STORE_LAYOUT = new Set(["horizontal-scroll", "covered-control", "text-overflow", "small-tap-target", "input-zoom"]);
const RANK = { high: 0, medium: 1, low: 2 } as const;

function journeyIssue(f: FindingGroup, run: RunResults) {
  const first = f.seen[0];
  const def = (() => { try { return stepById(first.step); } catch { return undefined; } })();
  const journey = def?.journey;
  const screens = [...new Set(f.seen.map((s) => s.project))];
  const steps = [...new Set(f.seen.map((s) => s.step))];
  const admin = f.path.startsWith("/admin") || journey?.role === "admin";
  const help = KIND_HELP[f.kind] ?? { expect: "", hint: "" };

  const failed = f.kind === "step-failed" || f.kind === "test-failed";
  const upTo = journey ? journey.steps.slice(0, journey.steps.findIndex((s) => s.id === def!.id) + 1) : [];
  const rel = (u: string) => u.replace(/^https?:\/\/[^/]+/, "");
  // A failed step needs the journey up to it; anything else just needs the page (one sighting per page).
  const pages = f.seen
    .filter((s) => s.url && !/journey-tote/.test(s.url)) // test-made products don't exist in a dev database
    .filter((s, i, a) => a.findIndex((x) => pathPatternOf(x.url) === pathPatternOf(s.url)) === i)
    .map((s) => `http://localhost:3000${rel(s.url)}`);
  const openList = pages.length ? `${pages[0]}${pages.length > 1 ? ` (also: ${pages.slice(1, 4).join(", ")})` : ""}` : `\`${f.path}\``;
  const byHand = failed
    ? upTo.map((s, i) => `${i + 1}. **${s.id} ${s.title}:** ${s.does}`).join("\n")
    : `1. Open ${openList}${journey?.role === "customer" ? " (log in as any customer first)" : ""}.\n2. ${f.kind === "covered-control" || f.kind === "horizontal-scroll" ? "Scroll to the bottom / try scrolling sideways." : "Find the element below."}\n3. See: ${f.message}${f.selector ? `\n   Element: \`${f.selector}\`` : ""}`;
  const grep = journey ? journey.id : first.step;
  const short = f.message.length > 90 ? `${f.message.slice(0, 87)}…` : f.message;
  const where = f.path ? ` on ${f.path}${f.paths.length > 1 ? ` (+${f.paths.length - 1} more)` : ""}` : "";
  const title = f.kind === "step-failed" && def
    ? `[${screens.join("/")}] ${journey!.title} → ${def.title} (${def.id}) doesn't work as expected${where}`
    : `[${screens.join("/")}] ${short}${f.message.includes(f.path) ? "" : where}`;

  const body = `## What's wrong
${f.message}

- **Kind:** \`${f.kind}\` (${f.severity}). ${help.hint}
- **Where:** ${f.paths.map((p) => `\`${p}\``).join(", ") || "?"}, during ${steps.map((s) => `\`${s}\``).join(", ")}${def ? ` (${journey!.title} → ${def.title})` : ""}
- **Screens:** ${screens.map((s) => `${s} ${SCREEN_SIZE[s] ?? ""}`).join(", ")}
${f.selector ? `- **Element:** \`${f.selector}\`\n` : ""}- **Found on:** commit \`${run.commit}\`, ${run.server} server, ${new Date(run.startedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
${f.seen.length > 1 ? `\n<details><summary>All ${f.seen.length} sightings</summary>\n\n${f.seen.map((s) => `- ${s.project} · ${s.step} · \`${s.url.replace(/^https?:\/\/[^/]+/, "")}\`: ${s.message}`).join("\n")}\n</details>\n` : ""}
## How to reproduce
**Automatically (exact):**
\`\`\`bash
npm run test:journeys -- --project=${screens[0]} --grep ${grep}
\`\`\`
Then open \`journey-report/index.html\`: this finding has fingerprint \`${f.fingerprint}\`. Add \`--headed\` to watch the browser.

**By hand:** \`npm run db:local\`, \`npm run dev\`, open http://localhost:3000 in Chrome with DevTools' device toolbar at ${SCREEN_SIZE[screens[0]] ?? screens[0]}${journey?.role === "admin" ? " (admin login: see CLAUDE.md, standing rule 2)" : ""}, then:
${byHand || `Open \`${f.path}\`.`}

## Expected
${failed && def ? `${def.expect}\n\n` : ""}${help.expect}

## Screenshots
{{SCREENSHOTS}}
## Fixing it
Comment that you're taking it, then in Claude Code: \`/fix-issue <this issue's number>\` (skill in \`.claude/skills/fix-issue\`). It reproduces this with the command above, fixes it, re-runs the journey and opens a PR that closes this issue.`;

  const labels = ["journey", "bug", `severity: ${f.severity}`, admin ? "area: admin" : "area: store"];
  if (STORE_LAYOUT.has(f.kind)) labels.push("layout");
  if (f.kind === "unlabelled-control" || f.kind === "small-tap-target") labels.push("accessibility");
  if (f.severity !== "high" && f.kind !== "step-failed") labels.push("good first issue");
  const shots = f.seen.filter((s) => s.shot).filter((s, i, a) => a.findIndex((x) => x.project === s.project) === i).slice(0, 3)
    .map((s) => ({ label: `${s.project} · ${s.step}`, file: join("journey-report", s.shot!) }));
  return { title, body, labels, shots };
}

async function journeys(args: string[]) {
  const file = "journey-report/results.json";
  if (!existsSync(file)) throw new Error("No journey-report/results.json yet: run `npm run test:journeys` first.");
  const run: RunResults = JSON.parse(readFileSync(file, "utf8"));
  const min = (val(args, "--min") ?? "low") as keyof typeof RANK;
  const only = val(args, "--only")?.split(",");
  const list = run.findings.filter((f) => !f.known && RANK[f.severity] <= RANK[min] && (!only || only.includes(f.fingerprint)));
  const create = args.includes("--create");
  const preview = val(args, "--preview");
  if (preview) {
    const f = run.findings.find((x) => x.fingerprint === preview);
    if (!f) throw new Error(`No finding ${preview} in the last run.`);
    const issue = journeyIssue(f, run);
    console.log(`TITLE: ${issue.title}\nLABELS: ${issue.labels.join(", ")}\nSCREENSHOTS: ${issue.shots.map((s) => s.file).join(", ")}\n\n${issue.body}`);
    return;
  }
  console.log(`${list.length} open finding(s) from the run of ${run.startedAt} (commit ${run.commit})${create ? "" : " — dry run, add --create to file"}:`);
  const existing = existingByFingerprint();
  for (const f of list) {
    const issue = journeyIssue(f, run);
    console.log(`\n[${f.severity}] ${f.fingerprint} ${f.kind}`);
    console.log(await fileIssue({ ...issue, fingerprint: f.fingerprint, create, existing }));
  }
  if (JOURNEYS.length === 0) console.log("(journey map is empty)");
}

async function fileOne(args: string[]) {
  const title = val(args, "--title");
  const bodyFile = val(args, "--body-file");
  if (!title || !bodyFile) throw new Error('file needs --title "…" and --body-file <markdown>');
  let body = readFileSync(bodyFile, "utf8");
  if (!body.includes("{{SCREENSHOTS}}")) body += "\n\n## Screenshots\n{{SCREENSHOTS}}\n";
  const shots = vals(args, "--shot").map((f) => {
    if (!existsSync(f)) throw new Error(`Screenshot not found: ${f}`);
    return { label: basename(f).replace(/\.\w+$/, "").replace(/[-_]/g, " "), file: f };
  });
  const labels = vals(args, "--label");
  const existing = existingByFingerprint();
  // Several --fingerprint: one issue for findings with one cause (the extra ones are marked too, so they aren't re-filed).
  const [fingerprint, ...also] = vals(args, "--fingerprint");
  const extra = also.map(MARKER).join("\n");
  console.log(await fileIssue({ title, body: extra ? `${body}\n\n${extra}` : body, labels: labels.length ? labels : ["bug"], shots, fingerprint, create: args.includes("--create"), existing }));
}

const val = (a: string[], k: string) => (a.includes(k) ? a[a.indexOf(k) + 1] : undefined);
const vals = (a: string[], k: string) => a.flatMap((x, i) => (x === k ? [a[i + 1]] : []));

const [cmd, ...rest] = process.argv.slice(2);
(cmd === "journeys" ? journeys(rest) : cmd === "file" ? fileOne(rest) : Promise.reject(new Error("Usage: issues.ts journeys [--create] | file --title … --body-file … [--create]")))
  .catch((e) => {
    console.error(e.stderr ? String(e.stderr) : e.message);
    process.exit(1);
  });
