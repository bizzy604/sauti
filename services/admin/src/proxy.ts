import { NextResponse, type NextRequest } from "next/server";

/**
 * Staff session gate (same pattern as services/web/src/proxy.ts): only the non-sensitive hint cookie is
 * checked here; the api enforces PLATFORM_ADMIN + 2FA on every call.
 */
export const ADMIN_COOKIE = "sauti_admin";

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (pathname === "/login" || req.cookies.has(ADMIN_COOKIE)) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/|favicon.ico|api/).*)"],
};
