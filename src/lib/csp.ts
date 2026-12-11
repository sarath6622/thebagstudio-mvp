/**
 * Content Security Policy (D-065, plan P2.7). Edge-safe and pure: middleware builds one per request with a
 * fresh nonce. Next.js reads the nonce from the request's CSP header and puts it on its own scripts;
 * `'strict-dynamic'` then lets those scripts add Razorpay Checkout and Cloudflare Turnstile
 * (both are injected by our code with createElement), and nothing else. An injected `<script>` in HTML has
 * no nonce, so it doesn't run.
 *
 * Mode: report-only until `CSP_ENFORCE=true` (the plan: watch the reports, then enforce). Violations are
 * POSTed to /api/csp-report and show in the server log.
 */

export const CSP_REPORT_PATH = "/api/csp-report";

/** Third parties the store uses. Add here (and nowhere else) when a new one is needed. */
const RAZORPAY = ["https://checkout.razorpay.com", "https://api.razorpay.com"];
const TURNSTILE = "https://challenges.cloudflare.com";
const BLOB_IMAGES = "https://*.public.blob.vercel-storage.com";

export function buildCsp(nonce: string, opts: { dev?: boolean; enforce?: boolean } = {}): string {
  const { dev = false, enforce = true } = opts;
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // Hosts after 'strict-dynamic' are ignored by current browsers; they're the fallback for old ones.
    "script-src": ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...RAZORPAY, TURNSTILE, ...(dev ? ["'unsafe-eval'"] : [])],
    // React `style={{…}}` props and Razorpay's overlay set inline styles. Styles can't run code.
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", BLOB_IMAGES, "https://*.razorpay.com"],
    "font-src": ["'self'", "data:"], // next/font serves Montserrat/Poppins from our own domain
    "connect-src": ["'self'", "https://*.razorpay.com", TURNSTILE, ...(dev ? ["ws:"] : [])],
    "frame-src": [...RAZORPAY, TURNSTILE],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    "report-uri": [CSP_REPORT_PATH],
  };
  const parts = Object.entries(directives).map(([k, v]) => `${k} ${v.join(" ")}`);
  // Browsers ignore (and warn about) this directive in a report-only policy.
  if (!dev && enforce) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

/** `Content-Security-Policy` when enforcing, otherwise the report-only header (nothing is blocked). */
export const cspHeaderName = (enforce: boolean) => (enforce ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only");

/** A random nonce, base64 (edge runtime: Web Crypto only). */
export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

/** Headers for every response (next.config.ts). The CSP itself comes from middleware (it needs a nonce). */
export const STATIC_SECURITY_HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }, // 2 years; no preload until the real domain is settled
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" }, // frame-ancestors 'none' for old browsers, and while the CSP is report-only
  {
    key: "Permissions-Policy",
    value: `camera=(), microphone=(), geolocation=(), usb=(), browsing-topics=(), payment=(self "${RAZORPAY[0]}" "${RAZORPAY[1]}")`,
  },
];
