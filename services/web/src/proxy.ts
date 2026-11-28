import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, loginRedirect } from "@/features/auth/guard";

/**
 * Next.js 16 Proxy (formerly middleware). Optimistic check only (03 §5): the hint cookie holds no
 * token; real authorisation happens in the API. Any value of the cookie counts as signed in.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const to = loginRedirect(pathname, search, request.cookies.has(SESSION_COOKIE));
  return to ? NextResponse.redirect(new URL(to, request.url)) : NextResponse.next();
}

export const config = {
  matcher: ["/w/:path*", "/m/:path*", "/account/:path*"],
};
