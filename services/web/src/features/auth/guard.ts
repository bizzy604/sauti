/** Route protection rule (03 §5): only the non-sensitive `sauti_session` hint cookie is checked. */
export const SESSION_COOKIE = "sauti_session";
const PROTECTED = [/^\/w(\/|$)/, /^\/m(\/|$)/, /^\/account(\/|$)/];

/** Static PWA files under /m (manifest, service worker, icons) must load without a session (03 §9.11). */
const PUBLIC_ASSETS = /^\/m\/(sw\.js|manifest\.webmanifest|icons\/[\w-]+\.png)$/;

export function isProtected(pathname: string): boolean {
  if (PUBLIC_ASSETS.test(pathname)) return false;
  return PROTECTED.some((r) => r.test(pathname));
}

/** Returns the login redirect path when the request must sign in first, else null. */
export function loginRedirect(pathname: string, search: string, hasSession: boolean): string | null {
  if (hasSession || !isProtected(pathname)) return null;
  return `/login?next=${encodeURIComponent(pathname + (search || ""))}`;
}

/** Only same-origin relative paths are honoured as a post-login destination (no open redirect). */
export function safeNext(next: string | null | undefined, fallback = "/w/ekusi-senate-2027/overview"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
