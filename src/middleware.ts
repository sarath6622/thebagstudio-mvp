import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

const USER_ROUTES = ["/account", "/orders", "/checkout", "/pay"];

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  const needsAdmin = pathname.startsWith("/admin");
  const needsUser = needsAdmin || USER_ROUTES.some((p) => pathname === p || pathname.startsWith(p + "/"));

  if (needsUser && !session) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  if (needsAdmin && session?.role !== "ADMIN") {
    return NextResponse.redirect(new URL("/", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/account/:path*", "/orders/:path*", "/checkout/:path*", "/pay/:path*"],
};
