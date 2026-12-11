import { describe, expect, it } from "vitest";
import { buildCsp, cspHeaderName, newNonce } from "./csp";

const directive = (csp: string, name: string) => csp.split("; ").find((d) => d.startsWith(name + " "))?.split(" ").slice(1) ?? [];

describe("buildCsp", () => {
  const csp = buildCsp("abc123");

  it("allows only nonced scripts and what they load", () => {
    const s = directive(csp, "script-src");
    expect(s).toContain("'nonce-abc123'");
    expect(s).toContain("'strict-dynamic'");
    expect(s).not.toContain("'unsafe-inline'");
    expect(s).not.toContain("'unsafe-eval'");
  });

  it("allows Razorpay and Turnstile frames", () => {
    expect(directive(csp, "frame-src")).toEqual(expect.arrayContaining(["https://api.razorpay.com", "https://checkout.razorpay.com", "https://challenges.cloudflare.com"]));
  });

  it("allows uploaded photos from Vercel Blob", () => {
    expect(directive(csp, "img-src")).toContain("https://*.public.blob.vercel-storage.com");
  });

  it("can't be framed, no plugins, no base hijack", () => {
    expect(directive(csp, "frame-ancestors")).toEqual(["'none'"]);
    expect(directive(csp, "object-src")).toEqual(["'none'"]);
    expect(directive(csp, "base-uri")).toEqual(["'self'"]);
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("report-only leaves out upgrade-insecure-requests (browsers ignore it there)", () => {
    expect(buildCsp("n", { enforce: false })).not.toContain("upgrade-insecure-requests");
  });

  it("dev allows eval and the reload socket, and stays on http", () => {
    const dev = buildCsp("n", { dev: true });
    expect(directive(dev, "script-src")).toContain("'unsafe-eval'");
    expect(directive(dev, "connect-src")).toContain("ws:");
    expect(dev).not.toContain("upgrade-insecure-requests");
  });
});

describe("helpers", () => {
  it("header name follows the mode", () => {
    expect(cspHeaderName(true)).toBe("Content-Security-Policy");
    expect(cspHeaderName(false)).toBe("Content-Security-Policy-Report-Only");
  });
  it("nonces are random base64", () => {
    const a = newNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(newNonce()).not.toBe(a);
  });
});
