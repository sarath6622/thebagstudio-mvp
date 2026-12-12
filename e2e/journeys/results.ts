import { createHash } from "node:crypto";
import type { Finding, Severity } from "./audit";
import { KNOWN } from "./known";

/** What one run produced: written by reporter.ts to journey-report/results.json, read by the issue script. */
export type StepResult = {
  id: string;
  project: string; // phone | tablet | desktop
  status: "passed" | "failed" | "skipped";
  url: string;
  error?: string;
  shot?: string; // path relative to journey-report/
};

/** The same problem seen on one or more screen sizes / steps. */
export type FindingGroup = {
  fingerprint: string;
  kind: string;
  severity: Severity;
  message: string;
  selector?: string;
  path: string; // first page it was seen on, ids replaced by :id
  paths: string[]; // every page it was seen on
  seen: { step: string; project: string; url: string; shot?: string; message: string }[];
  known?: string; // reason, when it's in known.ts
};

export type RunResults = {
  startedAt: string;
  commit: string;
  server: "dev" | "prod";
  baseURL: string;
  projects: { name: string; width: number; height: number }[];
  steps: StepResult[];
  findings: FindingGroup[];
};

/** Page path with database ids and order numbers replaced, so the same page on two runs matches. */
export function pathPattern(url: string) {
  try {
    return new URL(url).pathname.replace(/\/[a-z0-9]{20,}(?=\/|$)/g, "/:id").replace(/TBS-[A-Z0-9]+/g, ":order");
  } catch {
    return url;
  }
}

/**
 * Stable across runs and screen sizes. With an element: kind + element + message without numbers/quotes, so the
 * same component misbehaving on five pages is one problem (one issue). Without one: kind + page + message.
 */
export function fingerprint(kind: string, path: string, selector: string | undefined, message: string) {
  const msg = message.replace(/\d+/g, "#").replace(/“[^”]*”/g, "“…”").replace(/Journey Tote \w+/g, "Journey Tote");
  const sel = (selector ?? "").replace(/\[aria-label="[^"]*"\]/g, "[aria-label]"); // "Select Mini Pack 12" and "Select Gym Duffel" are one control
  return createHash("sha1").update([kind, selector ? "" : path, sel, msg].join("|")).digest("hex").slice(0, 10);
}

export function groupFindings(raw: { step: string; project: string; url: string; shot?: string; finding: Finding }[]): FindingGroup[] {
  const groups = new Map<string, FindingGroup>();
  for (const r of raw) {
    const path = pathPattern(r.url);
    const fp = fingerprint(r.finding.kind, path, r.finding.selector, r.finding.message);
    let g = groups.get(fp);
    if (!g) {
      const known = KNOWN.find(
        (k) => k.fingerprint === fp || (k.kind === r.finding.kind && k.match && k.match.test(`${r.finding.message} ${r.finding.selector ?? ""}`)),
      );
      g = { fingerprint: fp, kind: r.finding.kind, severity: r.finding.severity, message: r.finding.message, selector: r.finding.selector, path, paths: [], seen: [], known: known?.reason };
      groups.set(fp, g);
    }
    if (!g.paths.includes(path)) g.paths.push(path);
    g.seen.push({ step: r.step, project: r.project, url: r.url, shot: r.shot, message: r.finding.message });
  }
  const rank = { high: 0, medium: 1, low: 2 };
  return [...groups.values()].sort((a, b) => rank[a.severity] - rank[b.severity] || a.kind.localeCompare(b.kind));
}
