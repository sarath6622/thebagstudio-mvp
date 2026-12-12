import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";
import { buildCsp, cspHeaderName, newNonce } from "@/lib/csp";

const USER_ROUTES = ["/account", "/orders", "/checkout", "/pay"];

/**
 * The proxy (called middleware before Next 16) runs on every page (not on static files, images or API routes):
 * 1. Content Security Policy with a fresh nonce per request (D-065). Next.js reads the nonce from the
 *    request header and adds it to its own scripts.
 * 2. A cheap redirect only (D-059, D-064): no session cookie on a signed-in route → login. Whether the session
 *    is valid and whether the user is an admin is checked against the database by the pages and actions
 *    themselves (requireUser / requireAdmin), which never trust this.
 */
export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const needsUser = pathname.startsWith("/admin") || USER_ROUTES.some((p) => pathname === p || pathname.startsWith(p + "/"));
  if (needsUser && !req.cookies.get(SESSION_COOKIE)?.value) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }

  const enforce = process.env.CSP_ENFORCE === "true";
  const csp = buildCsp(newNonce(), { dev: process.env.NODE_ENV === "development", enforce });
  const header = cspHeaderName(enforce);
  const h = new Headers(req.headers);
  h.set(header, csp);
  // Lets requireAdmin send the admin back here after the authenticator code (D-060).
  if (pathname.startsWith("/admin")) h.set("x-tbs-path", pathname + search);
  const res = NextResponse.next({ request: { headers: h } });
  res.headers.set(header, csp);
  return res;
}

export const config = {
  // Pages only: static files, optimised images, uploaded photos, placeholders and API routes need no CSP.
  matcher: ["/((?!_next/static|_next/image|api/|monitoring|uploads/|placeholder/|brand/|favicon\\.ico|icon|apple-icon|robots\\.txt|sitemap\\.xml).*)"],
};
