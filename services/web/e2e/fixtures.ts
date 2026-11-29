import { test as base, expect, type Locator, type Page } from "@playwright/test";

/** Frozen app clock (03 §6.2); the mocks already use it, the browser clock follows so Date.now() agrees. */
export const MOCK_NOW = new Date("2026-06-28T09:30:00+03:00");
export const WS = "ekusi-senate-2027";
export const OFFICE = "office-ekusi-lore";

/**
 * `page` arrives signed in (the `sauti_session` hint cookie the proxy checks) with the clock frozen.
 * `anonPage` has no session (for proxy/redirect tests).
 */
export const test = base.extend<{ anonPage: Page }>({
  page: async ({ page, context, baseURL }, use) => {
    await context.addCookies([{ name: "sauti_session", value: "1", url: baseURL! }]);
    if (!process.env.E2E_REAL_CLOCK) await page.clock.setFixedTime(MOCK_NOW);
    await use(page);
  },
  anonPage: async ({ browser }, use) => {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    await use(p);
    await ctx.close();
  },
});
export { expect };

/** Open a workspace screen and wait for the client app to hydrate (main landmark present). */
export async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator("main").first()).toBeVisible();
}

/** The last open dialog (modals stack on top of drawers). */
export const dialog = (page: Page): Locator => page.getByRole("dialog").last();

/**
 * Dev role preview (rail avatar → "Preview as role"). Store state is per tab, so this keeps the page
 * (client-side only) and survives client navigation inside the workspace.
 */
export async function previewRole(page: Page, role: "OWNER" | "MANAGER" | "FINANCE" | "COORDINATOR" | "VIEWER") {
  const roleBtn = page.getByRole("button", { name: role, exact: true });
  if (!(await roleBtn.isVisible().catch(() => false))) await page.getByRole("button", { name: "Account menu" }).click();
  await roleBtn.click();
}

/** Client-side navigation through the section tabs (keeps the in-memory mock store). */
export async function tab(page: Page, label: string) {
  const link = page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: label, exact: true });
  const href = await link.getAttribute("href");
  await link.click();
  if (href) await page.waitForURL((u) => u.pathname === href, { timeout: 90_000 });
}

/** First paint of a route can include a dev-server compile; allow for it. */
export const SLOW = { timeout: 90_000 };
