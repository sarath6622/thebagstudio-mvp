import { JOURNEYS, PERMISSIONS, ROLES } from "./map";
import type { RunResults } from "./results";

/**
 * One self-contained HTML page. Without results it is the journey map (docs/testing/journey-map.html):
 * roles, permissions and every step with what should happen. With results (journey-report/index.html) each
 * step also shows passed / failed / not run per screen size with its screenshot, and the findings on top.
 */

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const PROJECTS = ["phone", "tablet", "desktop"];

export function renderPage(run?: RunResults) {
  const title = run ? "Journey report — The Bag Studio" : "Journey map — The Bag Studio";
  const projects = run?.projects.map((p) => p.name) ?? PROJECTS;
  const stepOf = (id: string, project: string) => run?.steps.find((s) => s.id === id && s.project === project);

  const findings = run?.findings ?? [];
  const open = findings.filter((f) => !f.known);
  const accepted = findings.filter((f) => f.known);
  const count = (st: string) => run?.steps.filter((s) => s.status === st).length ?? 0;

  const summary = run
    ? `<section class="summary">
        <div class="stat"><b>${count("passed")}</b><span>steps passed</span></div>
        <div class="stat ${count("failed") ? "bad" : ""}"><b>${count("failed")}</b><span>steps failed</span></div>
        <div class="stat ${count("skipped") ? "warn" : ""}"><b>${count("skipped")}</b><span>not reached</span></div>
        <div class="stat ${open.some((f) => f.severity === "high") ? "bad" : open.length ? "warn" : ""}"><b>${open.length}</b><span>open findings</span></div>
        <p class="meta">Run ${esc(new Date(run.startedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }))} IST · commit <code>${esc(run.commit)}</code> · ${esc(run.server)} server · screens ${run.projects.map((p) => `${esc(p.name)} ${p.width}×${p.height}`).join(", ")}</p>
      </section>`
    : `<p class="lead">What each kind of user can do in the store, and what should happen at every step. Generated from <code>e2e/journeys/map.ts</code>; the automated steps run with <code>npm run test:journeys</code> on a phone, a tablet and a desktop screen.</p>`;

  const findingRow = (f: (typeof findings)[number]) => {
    const screens = [...new Set(f.seen.map((s) => s.project))];
    const steps = [...new Set(f.seen.map((s) => s.step))];
    const shots = f.seen.filter((s) => s.shot).slice(0, 3).map((s) => `<a href="${esc(s.shot)}" target="_blank">${esc(s.project)} · ${esc(s.step)}</a>`).join(" ");
    return `<tr>
      <td><span class="sev ${f.severity}">${f.severity}</span></td>
      <td><code>${esc(f.kind)}</code><div class="fp">${esc(f.fingerprint)}</div></td>
      <td>${esc(f.message)}${f.selector ? `<div class="sel"><code>${esc(f.selector)}</code></div>` : ""}${f.known ? `<div class="known">Accepted: ${esc(f.known)}</div>` : ""}</td>
      <td>${f.paths.map((p) => `<code>${esc(p)}</code>`).join(" ")}<div class="fp">${steps.map(esc).join(", ")}</div></td>
      <td>${screens.map((s) => `<span class="chip">${esc(s)}</span>`).join(" ")}</td>
      <td class="shots">${shots}</td>
    </tr>`;
  };
  const findingsTable = (list: typeof findings) => `<table class="findings"><thead><tr><th>Severity</th><th>Kind</th><th>What's wrong</th><th>Where</th><th>Screens</th><th>Screenshots</th></tr></thead><tbody>${list.map(findingRow).join("")}</tbody></table>`;

  const findingsSection = run
    ? `<section><h2>Findings</h2>
        ${open.length ? findingsTable(open) : `<p class="ok">No open findings.</p>`}
        <p class="hint">File them as GitHub issues with <code>npm run journeys:issues</code> (dry run) and <code>-- --create</code>. Accept one on purpose by adding it to <code>e2e/journeys/known.ts</code>.</p>
        ${accepted.length ? `<details><summary>${accepted.length} accepted</summary>${findingsTable(accepted)}</details>` : ""}
      </section>`
    : "";

  const cell = (v: boolean | string) => (v === true ? `<td class="yes">✓</td>` : v === false ? `<td class="no">—</td>` : `<td class="cond">✓ <span>${esc(v)}</span></td>`);
  const permissions = `<section><h2>Who can do what</h2>
    <div class="roles">${ROLES.map((r) => `<div><b>${esc(r.name)}</b><span>${esc(r.who)}</span></div>`).join("")}</div>
    <table class="perms"><thead><tr><th></th>${ROLES.map((r) => `<th>${esc(r.name)}</th>`).join("")}</tr></thead>
    <tbody>${PERMISSIONS.map((p) => `<tr><td>${esc(p.what)}</td>${cell(p.guest)}${cell(p.customer)}${cell(p.admin)}${cell(p.owner)}</tr>`).join("")}</tbody></table></section>`;

  const statusCell = (id: string, project: string, manual: boolean) => {
    if (manual) return `<td class="st manual">manual</td>`;
    if (!run) return `<td class="st auto">auto</td>`;
    const s = stepOf(id, project);
    if (!s) return `<td class="st skipped">not run</td>`;
    const label = s.status === "passed" ? "✓ passed" : s.status === "failed" ? "✗ failed" : "not reached";
    const err = s.error ? ` title="${esc(s.error.split("\n")[0])}"` : "";
    return `<td class="st ${s.status}"${err}>${s.shot ? `<a href="${esc(s.shot)}" target="_blank">${label}<img loading="lazy" src="${esc(s.shot)}" alt=""></a>` : label}</td>`;
  };

  const journeys = `<section><h2>Journeys</h2>
    <nav class="toc">${JOURNEYS.map((j) => `<a href="#${j.id}">${esc(j.id)} · ${esc(j.title)}</a>`).join("")}</nav>
    ${JOURNEYS.map((j) => `<article id="${j.id}" class="journey">
      <header><span class="role ${j.role}">${esc(ROLES.find((r) => r.id === j.role)!.name)}</span><h3>${esc(j.id)} · ${esc(j.title)}</h3></header>
      <p class="goal">${esc(j.goal)}${j.spec ? ` <code>${esc(j.spec)}</code>` : ""}</p>
      <table class="steps"><thead><tr><th>Step</th><th>What you do</th><th>What should happen</th>${(run ? projects : ["Automated"]).map((p) => `<th>${esc(p)}</th>`).join("")}</tr></thead>
      <tbody>${j.steps.map((s) => `<tr id="${s.id}"><td><b>${esc(s.id)}</b><br>${esc(s.title)}</td><td>${esc(s.does)}</td><td>${esc(s.expect)}</td>${run ? projects.map((p) => statusCell(s.id, p, s.auto === false)).join("") : statusCell(s.id, "", s.auto === false)}</tr>`).join("")}</tbody></table>
    </article>`).join("")}
  </section>`;

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>
:root{--ink:#1d1d1f;--muted:#6b6b70;--line:#e4e2dc;--bg:#faf9f6;--charcoal:#26262a;--yellow:#ffe300;--good:#1f7a4d;--warn:#a15c00;--bad:#b42318}
*{box-sizing:border-box}body{margin:0;font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink);background:var(--bg)}
.top{background:var(--charcoal);color:#fff;padding:20px 24px;border-bottom:4px solid var(--yellow)}.top h1{margin:0;font-size:20px}.top p{margin:4px 0 0;color:#c9c9cc}
main{max-width:1280px;margin:0 auto;padding:16px 24px 64px}h2{font-size:18px;margin:32px 0 12px}h3{margin:0;font-size:16px}
code{font:12px ui-monospace,Menlo,monospace;background:#efede7;padding:1px 4px;border-radius:4px}
table{width:100%;border-collapse:collapse;background:#fff;border:1px solid var(--line);border-radius:10px;overflow:hidden}
th,td{text-align:left;vertical-align:top;padding:8px 10px;border-bottom:1px solid var(--line)}th{background:#f3f1ec;font-size:12px;color:var(--muted);font-weight:600}
.lead{color:var(--muted);max-width:760px}.hint,.meta{color:var(--muted);font-size:12px}
.summary{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:16px}.stat{background:#fff;border:1px solid var(--line);border-radius:10px;padding:10px 14px;min-width:120px}
.stat b{display:block;font-size:22px}.stat span{color:var(--muted);font-size:12px}.stat.bad b{color:var(--bad)}.stat.warn b{color:var(--warn)}.meta{flex-basis:100%;margin:0}
.sev{font-size:11px;font-weight:700;text-transform:uppercase;padding:2px 6px;border-radius:4px}.sev.high{background:#fde7e5;color:var(--bad)}.sev.medium{background:#fff1dc;color:var(--warn)}.sev.low{background:#eeeeec;color:var(--muted)}
.fp{color:var(--muted);font-size:11px;margin-top:2px}.sel{margin-top:4px}.known{margin-top:4px;color:var(--good);font-size:12px}.chip{display:inline-block;font-size:11px;border:1px solid var(--line);border-radius:99px;padding:0 6px}
.shots a{display:block;font-size:12px}.ok{color:var(--good);font-weight:600}
.roles{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-bottom:12px}.roles div{background:#fff;border:1px solid var(--line);border-radius:10px;padding:8px 12px}.roles span{display:block;color:var(--muted);font-size:12px}
.perms td.yes{color:var(--good);font-weight:700}.perms td.no{color:#b8b6b0}.perms td.cond{color:var(--good)}.perms td.cond span{color:var(--muted);font-size:12px;display:block}
.toc{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}.toc a{font-size:12px;background:#fff;border:1px solid var(--line);border-radius:99px;padding:3px 10px;color:var(--ink);text-decoration:none}
.journey{margin-top:20px}.journey header{display:flex;gap:10px;align-items:center}.goal{color:var(--muted);margin:4px 0 8px}
.role{font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:var(--charcoal);color:#fff}
.steps td:nth-child(1){width:150px}.steps td:nth-child(2),.steps td:nth-child(3){width:28%}
.st{font-size:12px;white-space:nowrap}.st img{display:block;width:96px;max-height:120px;object-fit:cover;object-position:top;border:1px solid var(--line);border-radius:6px;margin-top:4px}
.st a{color:inherit;text-decoration:none}.st.passed{color:var(--good)}.st.failed{color:var(--bad);font-weight:700}.st.skipped{color:var(--warn)}.st.manual{color:var(--muted);font-style:italic}.st.auto{color:var(--good)}
@media (max-width:700px){main{padding:12px}.steps td:nth-child(2),.steps td:nth-child(3){width:auto}table{display:block;overflow-x:auto}}
</style></head><body>
<div class="top"><h1>${title}</h1><p>${run ? "Every journey step on phone, tablet and desktop, with what went wrong." : "Roles, permissions and the expected behaviour of every journey."}</p></div>
<main>${summary}${findingsSection}${permissions}${journeys}</main></body></html>`;
}
