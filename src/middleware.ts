import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";

const USER_ROUTES = ["/account", "/orders", "/checkout", "/pay"];

/**
 * A cheap redirect only (D-059): no session cookie on a signed-in route → login. Whether the session is
 * valid (not revoked or expired) and whether the user is an admin is checked against the database by the
 * pages and actions themselves (requireUser / requireAdmin), which never trust this.
 */
export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const needsUser = pathname.startsWith("/admin") || USER_ROUTES.some((p) => pathname === p || pathname.startsWith(p + "/"));
  if (needsUser && !req.cookies.get(SESSION_COOKIE)?.value) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  if (pathname.startsWith("/admin")) {
    // Lets requireAdmin send the admin back here after the authenticator code (D-060).
    const h = new Headers(req.headers);
    h.set("x-tbs-path", pathname + search);
    return NextResponse.next({ request: { headers: h } });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/account/:path*", "/orders/:path*", "/checkout/:path*", "/pay/:path*"],
};
