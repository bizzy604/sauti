import { describe, expect, it } from "vitest";
import { isProtected, loginRedirect, safeNext } from "./guard";

describe("route guard", () => {
  it("protects workspace, mobile and account pages", () => {
    expect(isProtected("/w/ekusi-senate-2027/overview")).toBe(true);
    expect(isProtected("/m")).toBe(true);
    expect(isProtected("/m/ekusi-senate-2027/briefing")).toBe(true);
    expect(isProtected("/account/security")).toBe(true);
  });
  it("leaves public pages open", () => {
    for (const p of ["/login", "/login/2fa", "/forgot", "/join/ekusi-senate-2027", "/invite/abc", "/", "/media", "/web"]) expect(isProtected(p)).toBe(false);
  });
  it("lets the PWA manifest, service worker and icons load signed-out, but nothing else under /m", () => {
    for (const p of ["/m/sw.js", "/m/manifest.webmanifest", "/m/icons/icon-192.png", "/m/icons/icon-maskable-512.png"]) expect(isProtected(p)).toBe(false);
    for (const p of ["/m/sw.js/x", "/m/icons/../briefing", "/m/ekusi-senate-2027", "/m/icons", "/m/evil.js"]) expect(isProtected(p)).toBe(true);
  });
  it("redirects with next only when the hint cookie is missing", () => {
    expect(loginRedirect("/w/x/overview", "?a=1", false)).toBe("/login?next=%2Fw%2Fx%2Foverview%3Fa%3D1");
    expect(loginRedirect("/w/x/overview", "", true)).toBeNull();
  });
  it("rejects open redirects", () => {
    expect(safeNext("//evil.com")).toBe("/w/ekusi-senate-2027/overview");
    expect(safeNext("https://evil.com")).toBe("/w/ekusi-senate-2027/overview");
    expect(safeNext("/\\evil.com")).toBe("/w/ekusi-senate-2027/overview");
    expect(safeNext("/w/x/supporters")).toBe("/w/x/supporters");
  });
});
