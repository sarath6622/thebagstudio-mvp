import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { istDayStart, istYear, istYmd } from "./dates";

/**
 * D-070: dates must be shown in India time. Servers run on UTC and the developer's laptop on IST, so a missing
 * time zone looks right locally and is wrong live. This scans the source so it can't creep back in.
 */

const SRC = path.join(__dirname, "..");
/** Client-side calendar widgets: they work on the admin's own (Indian) device clock on purpose. */
const ALLOW_LOCAL_CLOCK = new Set(["components/ui/DatePicker.tsx"]);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name) ? [p] : [];
  });
}

/** The argument text of a call starting at `open` (index of "("), with nested parentheses. */
function argsAt(src: string, open: number) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "(") depth++;
    else if (src[i] === ")" && --depth === 0) return src.slice(open + 1, i);
  }
  return src.slice(open + 1);
}

const DATE_PARTS = /\b(day|month|year|hour|minute|second|weekday|dateStyle|timeStyle)\b/;

describe("dates are shown in India time", () => {
  const all = files(SRC).map((p) => ({ rel: path.relative(SRC, p), src: readFileSync(p, "utf8") }));

  it("every toLocale*String with date parts names a time zone", () => {
    const bad: string[] = [];
    for (const { rel, src } of all) {
      for (const m of src.matchAll(/\.(toLocaleDateString|toLocaleTimeString|toLocaleString)\(/g)) {
        const args = argsAt(src, m.index! + m[0].length - 1);
        const isDate = m[1] !== "toLocaleString" || DATE_PARTS.test(args);
        if (isDate && !args.includes("timeZone")) bad.push(`${rel}:${src.slice(0, m.index).split("\n").length}  ${m[1]}(${args})`);
      }
    }
    expect(bad, "add timeZone: \"Asia/Kolkata\" (IST_TZ from lib/dates.ts)").toEqual([]);
  });

  it("no calendar maths on the server's clock (use istYmd / istDayStart)", () => {
    const bad: string[] = [];
    for (const { rel, src } of all) {
      if (ALLOW_LOCAL_CLOCK.has(rel.split(path.sep).join("/"))) continue;
      for (const m of src.matchAll(/\.(getFullYear|getMonth|getDate|getDay|getHours|setHours|setDate)\(/g)) {
        bad.push(`${rel}:${src.slice(0, m.index).split("\n").length}  .${m[1]}()`);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("IST helpers", () => {
  it("an order at 00:02 IST belongs to that IST day, not the UTC one", () => {
    const d = new Date("2026-12-10T18:32:00Z"); // = 11 Dec 00:02 IST
    expect(istYmd(d)).toBe("2026-12-11");
    expect(d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })).toMatch(/11 Dec 2026.*12:02/i);
  });
  it("day starts at midnight IST", () => {
    expect(istDayStart("2026-12-11").toISOString()).toBe("2026-12-10T18:30:00.000Z");
  });
  it("the year turns at midnight IST", () => {
    expect(istYear(new Date("2026-12-31T18:29:00Z"))).toBe(2026);
    expect(istYear(new Date("2026-12-31T18:30:00Z"))).toBe(2027);
  });
});
