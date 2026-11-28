"use client";
import { SESSION_COOKIE } from "./guard";

/** Mock BFF: login sets the hint cookie; the real BFF sets it alongside the httpOnly refresh cookie. */
export function setSessionCookie() {
  document.cookie = `${SESSION_COOKIE}=1; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`;
}
export function clearSessionCookie() {
  document.cookie = `${SESSION_COOKIE}=; path=/; max-age=0; samesite=lax`;
}
