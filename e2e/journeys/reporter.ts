import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { FullConfig, Reporter, Suite, TestCase, TestResult } from "@playwright/test/reporter";
import type { Finding } from "./audit";
import type { StepRecord } from "./journey";
import { JOURNEYS } from "./map";
import { renderPage } from "./render";
import { groupFindings, type RunResults, type StepResult } from "./results";

/**
 * Collects what journey.ts attached to each step and writes:
 * - journey-report/index.html: the map with each step's result and screenshot per screen size, findings on top;
 * - journey-report/results.json: the same as data, for `npm run journeys:issues`;
 * - journey-report/shots/<screen>/<step>.png.
 */
export const OUT = "journey-report";

class JourneyReporter implements Reporter {
  private steps: StepResult[] = [];
  private raw: { step: string; project: string; url: string; shot?: string; finding: Finding }[] = [];
  private config!: FullConfig;
  private startedAt = new Date().toISOString();
  private specFiles = new Set<string>();
  private ranProjects = new Set<string>();

  onBegin(config: FullConfig, suite: Suite) {
    this.config = config;
    rmSync(OUT, { recursive: true, force: true });
    mkdirSync(OUT, { recursive: true });
    for (const t of suite.allTests()) {
      this.specFiles.add(t.location.file.replace(/\\/g, "/"));
      this.ranProjects.add(t.parent.project()?.name ?? "default");
    }
  }

  onTestEnd(test: TestCase, result: TestResult) {
    const project = test.parent.project()?.name ?? "default";
    if (result.status === "skipped" || (result.retry < test.retries && result.status !== "passed")) return; // only the final attempt counts
    const shots = new Map<string, string>();
    for (const a of result.attachments) {
      if (!a.name.startsWith("journey-shot:") || !a.path) continue;
      const id = a.name.slice("journey-shot:".length);
      const rel = `shots/${project}/${id}.png`;
      mkdirSync(join(OUT, "shots", project), { recursive: true });
      copyFileSync(a.path, join(OUT, rel));
      shots.set(id, rel);
    }
    let recorded = false;
    for (const a of result.attachments) {
      if (!a.name.startsWith("journey-step:") || !a.body) continue;
      const rec = JSON.parse(a.body.toString()) as StepRecord;
      recorded = true;
      const shot = shots.get(rec.id);
      this.steps.push({ id: rec.id, project, status: rec.status, url: rec.url, error: rec.error, shot });
      for (const finding of rec.findings) this.raw.push({ step: rec.id, project, url: rec.url, shot, finding });
      if (rec.status === "failed") {
        const firstLine = (rec.error ?? "").split("\n").find((l) => l.trim()) ?? "failed";
        this.raw.push({ step: rec.id, project, url: rec.url, shot, finding: { kind: "step-failed", severity: "high", message: `${rec.id} didn't do what the journey map says: ${firstLine.trim()}` } });
      }
    }
    if (!recorded && result.status !== "passed") {
      const msg = (result.error?.message ?? "failed").replace(/\u001b\[[0-9;]*m/g, "").split("\n")[0];
      this.raw.push({ step: test.title, project, url: "", finding: { kind: "test-failed", severity: "high", message: `“${test.title}” failed before its first step: ${msg}` } });
    }
  }

  async onEnd() {
    const projects = this.config.projects.filter((p) => this.ranProjects.has(p.name)).map((p) => ({ name: p.name, width: p.use.viewport?.width ?? 0, height: p.use.viewport?.height ?? 0 }));
    // Automated steps of the specs that ran, which never reported: a serial test stopped before them.
    const ran = (spec?: string) => !!spec && [...this.specFiles].some((f) => f.endsWith(spec));
    for (const j of JOURNEYS.filter((j) => ran(j.spec))) {
      for (const s of j.steps.filter((s) => s.auto !== false)) {
        for (const p of projects) {
          if (!this.steps.some((r) => r.id === s.id && r.project === p.name)) this.steps.push({ id: s.id, project: p.name, status: "skipped", url: "" });
        }
      }
    }
    let commit = "unknown";
    try {
      commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
      if (execFileSync("git", ["status", "--porcelain", "--", "src"], { encoding: "utf8" }).trim()) commit += " (+ local changes)";
    } catch {}
    const run: RunResults = {
      startedAt: this.startedAt,
      commit,
      server: process.env.E2E_SERVER === "prod" ? "prod" : "dev",
      baseURL: String(this.config.projects[0]?.use.baseURL ?? ""),
      projects,
      steps: this.steps,
      findings: groupFindings(this.raw),
    };
    writeFileSync(join(OUT, "results.json"), JSON.stringify(run, null, 2));
    writeFileSync(join(OUT, "index.html"), renderPage(run));
    const open = run.findings.filter((f) => !f.known);
    console.log(`\nJourney report: ${OUT}/index.html — ${run.steps.filter((s) => s.status === "failed").length} failed steps, ${open.length} open findings.`);
  }

  printsToStdio() {
    return false;
  }
}

export default JourneyReporter;
