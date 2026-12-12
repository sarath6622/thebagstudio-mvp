import type { Page } from "@playwright/test";

/**
 * Checks run on the page after every journey step. They look for problems a person would notice on that
 * screen size, without knowing what the page is for:
 *
 * | kind               | severity | what it means                                                         |
 * |--------------------|----------|-----------------------------------------------------------------------|
 * | horizontal-scroll  | medium   | the page scrolls sideways: something is wider than the screen         |
 * | covered-control    | medium   | at the bottom of the page a button/link is hidden under a fixed bar   |
 * | text-overflow      | medium   | a button's text spills out of it                                      |
 * | broken-image       | medium   | an image failed to load                                               |
 * | small-tap-target   | low      | a tappable thing is smaller than 24×24 px (phones/tablets; WCAG 2.5.8) |
 * | input-zoom         | low      | an input's text is under 16px, so iPhones zoom in on focus (phones)   |
 * | unlabelled-control | low      | a button/link has no text or label for screen readers                 |
 *
 * Runtime problems (console errors, crashes, failed requests) are caught in journey.ts while the step runs.
 * To silence a finding on purpose, add it to known.ts with a reason; to exempt an element, give it
 * `data-journey-ignore`.
 */

export type Severity = "high" | "medium" | "low";
export type Finding = { kind: string; severity: Severity; message: string; selector?: string };
export type Screen = "phone" | "tablet" | "desktop";

export async function auditPage(page: Page, screen: Screen): Promise<Finding[]> {
  return page.evaluate(runChecks, { screen });
}

/** Runs inside the browser: must not use anything from outside its own body. */
async function runChecks({ screen }: { screen: Screen }): Promise<Finding[]> {
  const out: Finding[] = [];
  const W = document.documentElement.clientWidth;
  const H = window.innerHeight;
  // The Next.js dev indicator isn't part of the app.
  document.querySelectorAll("nextjs-portal").forEach((e) => ((e as HTMLElement).style.display = "none"));

  const cssPath = (el: Element) => {
    const parts: string[] = [];
    for (let e: Element | null = el; e && e !== document.body && parts.length < 3; e = e.parentElement) {
      if (e.id) { parts.unshift(`#${e.id}`); break; }
      const label = e.getAttribute("aria-label");
      const cls = [...e.classList].filter((c) => !/[:[\]/]/.test(c)).slice(0, 2).map((c) => `.${c}`).join("");
      parts.unshift(e.tagName.toLowerCase() + (label ? `[aria-label="${label}"]` : cls));
      if (label) break;
    }
    return parts.join(" > ");
  };
  const describe = (el: Element) => {
    const text = (el.getAttribute("aria-label") || (el as HTMLElement).innerText || el.getAttribute("title") || "").trim().replace(/\s+/g, " ").slice(0, 40);
    return text ? `“${text}”` : `<${el.tagName.toLowerCase()}>`;
  };
  const skipped = (el: Element) => !!el.closest("[data-journey-ignore],[aria-hidden='true'],[inert],nextjs-portal,.sr-only");
  const shown = (el: Element) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  };
  const interactive = [...document.querySelectorAll<HTMLElement>(
    "a[href], button, input:not([type=hidden]), textarea, select, [role=button], [role=combobox], [role=switch], [role=tab], [role=checkbox]",
  )].filter((el) => !skipped(el) && shown(el));

  // 1. Sideways scrolling, and the elements causing it (the innermost ones that stick out).
  const docWidth = document.documentElement.scrollWidth;
  if (docWidth > W + 1) {
    // Is the element inside a box that scrolls/clips it sideways? An absolutely positioned element escapes
    // every overflow box between it and its containing block (its nearest positioned ancestor).
    const clipped = (el: Element) => {
      let pos = getComputedStyle(el).position;
      if (pos === "fixed") return true; // fixed elements never widen the page
      let escaping = pos === "absolute";
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const cs = getComputedStyle(a);
        if (escaping && cs.position === "static") continue;
        if (cs.overflowX !== "visible") return true;
        pos = cs.position;
        if (pos === "fixed") return true;
        escaping = pos === "absolute";
      }
      return false;
    };
    // Invisible elements (opacity 0, visibility hidden, closed popovers) widen the page too, so don't skip them.
    const hasBox = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const wide = [...document.body.querySelectorAll("*")].filter(
      (el) => !el.closest("nextjs-portal") && hasBox(el) && el.getBoundingClientRect().right > W + 1 && !clipped(el),
    );
    const set = new Set(wide);
    let leaves = wide.filter((el) => ![...el.children].some((c) => set.has(c)));
    // Nothing sticks out on its own: a container grew instead. Name the outermost one wider than the screen.
    if (!leaves.length) {
      leaves = [...document.body.querySelectorAll("*")].filter((el) => hasBox(el) && el.getBoundingClientRect().width > W + 1 && (el.parentElement?.getBoundingClientRect().width ?? 0) <= W + 1);
    }
    out.push({
      kind: "horizontal-scroll",
      severity: "medium",
      message: `The page scrolls sideways: it is ${docWidth - W}px wider than the screen${leaves[0] ? `, because of ${describe(leaves[0])}` : ""}`,
      selector: leaves.slice(0, 3).map(cssPath).join("  |  ") || undefined,
    });
  }

  // 2. Text spilling out of buttons.
  for (const el of interactive) {
    if (!(el.tagName === "BUTTON" || /\bbtn/.test(el.className))) continue;
    if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX === "visible") {
      out.push({ kind: "text-overflow", severity: "medium", message: `The text of ${describe(el)} spills out of the button`, selector: cssPath(el) });
    }
  }

  // 3. Images that failed to load (lazy images that haven't started yet are skipped).
  for (const img of document.querySelectorAll("img")) {
    if (skipped(img) || !img.getAttribute("src")) continue;
    if (img.complete && img.naturalWidth === 0) {
      out.push({ kind: "broken-image", severity: "medium", message: `An image didn't load: ${img.getAttribute("src")!.slice(0, 80)}`, selector: cssPath(img) });
    }
  }

  // 4. Touch-screen checks.
  if (screen !== "desktop") {
    for (const el of interactive) {
      const r = el.getBoundingClientRect();
      const inlineLink = el.tagName === "A" && getComputedStyle(el).display === "inline";
      const checkbox = el instanceof HTMLInputElement && ["checkbox", "radio"].includes(el.type) && !!el.closest("label");
      if (inlineLink || checkbox) continue; // links inside sentences and labelled checkboxes are exempt (WCAG 2.5.8)
      if (r.width >= 24 && r.height >= 24) continue;
      // WCAG 2.5.8 spacing exception: a small target is fine if a 24×24 box around its centre touches no other target.
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const box = { l: cx - Math.max(12, r.width / 2), r: cx + Math.max(12, r.width / 2), t: cy - Math.max(12, r.height / 2), b: cy + Math.max(12, r.height / 2) };
      const crowded = interactive.find((o) => {
        if (o === el || o.contains(el) || el.contains(o)) return false;
        const q = o.getBoundingClientRect();
        return q.left < box.r && q.right > box.l && q.top < box.b && q.bottom > box.t;
      });
      if (crowded) {
        out.push({ kind: "small-tap-target", severity: "low", message: `${describe(el)} is only ${Math.round(r.width)}×${Math.round(r.height)}px and right next to ${describe(crowded)}: easy to tap the wrong one (at least 24×24, or more space)`, selector: cssPath(el) });
      }
    }
  }
  if (screen === "phone") {
    for (const el of interactive) {
      const isText = (el instanceof HTMLInputElement && !["checkbox", "radio", "file", "range", "submit", "button", "color"].includes(el.type)) || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
      if (isText && parseFloat(getComputedStyle(el).fontSize) < 16) {
        out.push({ kind: "input-zoom", severity: "low", message: `${describe(el)} has ${getComputedStyle(el).fontSize} text: iPhones zoom the page when it's tapped (use 16px)`, selector: cssPath(el) });
      }
    }
  }

  // 5. Controls with no name for screen readers.
  for (const el of interactive) {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) continue;
    const named = (el.innerText || "").trim() || el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.getAttribute("title") || el.querySelector("img[alt]:not([alt=''])");
    const what = el.tagName === "A" ? "link" : el.tagName === "BUTTON" ? "button" : `<${el.tagName.toLowerCase()}>`;
    if (!named) out.push({ kind: "unlabelled-control", severity: "low", message: `A ${what} has no text or aria-label, so screen readers can't say what it does`, selector: cssPath(el) });
  }

  // 6. At the very bottom of the page, nothing tappable may be hidden under a fixed/sticky bar.
  const startY = window.scrollY;
  window.scrollTo(0, document.documentElement.scrollHeight);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const pinned = (el: Element | null) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const pos = getComputedStyle(e).position;
      if (pos === "fixed" || pos === "sticky") return e;
    }
    return null;
  };
  for (const el of interactive) {
    if (pinned(el)) continue; // part of a bar itself
    const r = el.getBoundingClientRect();
    if (r.bottom <= 0 || r.top >= H || r.right <= 0 || r.left >= W) continue;
    const x = Math.min(W - 1, Math.max(0, r.left + r.width / 2));
    const y = Math.min(H - 1, Math.max(0, r.top + r.height / 2));
    const top = document.elementFromPoint(x, y);
    if (!top || el.contains(top) || top.contains(el)) continue;
    const bar = pinned(top);
    // Only bars along the bottom can make something unreachable; a sticky header just needs a scroll up.
    if (bar && !bar.contains(el) && !skipped(bar) && bar.getBoundingClientRect().top >= H / 2) {
      out.push({ kind: "covered-control", severity: "medium", message: `${describe(el)} is hidden under ${describe(bar)} even when scrolled to the bottom`, selector: cssPath(el) });
    }
  }
  window.scrollTo(0, startY);

  // One finding per kind + element (a list of 20 identical chips is one problem).
  const seen = new Set<string>();
  return out.filter((f) => {
    const key = `${f.kind}|${f.selector}|${f.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
