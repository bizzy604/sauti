import { expect, open, previewRole, SLOW, tab, test, WS } from "./fixtures";

test.describe("auth (03 §5, proxy.ts)", () => {
  test("signed-out workspace request redirects to login, sign-in returns to it", async ({ anonPage: page }) => {
    await page.goto(`/w/${WS}/supporters`);
    await expect(page).toHaveURL(/\/login\?next=%2Fw%2Fekusi-senate-2027%2Fsupporters/);
    const submit = page.getByRole("button", { name: /Enter email & password|Sign in/ });
    await expect(submit).toBeDisabled();
    await page.getByLabel("Email").fill("akiru@ekusi2027.co.ke");
    await page.getByLabel("Password").fill("devmock-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(new RegExp(`/w/${WS}/supporters`));
    await expect(page.getByText("TOTAL SUPPORTERS", { exact: false })).toBeVisible(SLOW);
  });

  test("public pages stay public", async ({ anonPage: page }) => {
    for (const path of ["/login", "/forgot", `/join/${WS}`]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(200);
      await expect(page).toHaveURL(new RegExp(path.replace(/\//g, "\\/")));
    }
  });
});

test.describe("role gating via dev preview (03 §6.5, rbac.v1.json)", () => {
  test("COORDINATOR: masked phones, no write controls, no Donors tab", async ({ page }) => {
    await open(page, `/w/${WS}/supporters`);
    await previewRole(page, "COORDINATOR");
    await expect(page.getByText("+254 7•• ••• 118").first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Import CSV/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Add Contact/ })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Donors" })).toHaveCount(0);
  });

  test("VIEWER: Supporters is a 403 card, not a skeleton", async ({ page }) => {
    await open(page, `/w/${WS}/supporters`);
    await previewRole(page, "VIEWER");
    await expect(page.getByText("403 · No access", { exact: false })).toBeVisible();
    await expect(page.getByText("You can't open Supporters")).toBeVisible();
  });

  test("FINANCE: Overview, Events, Geo, Donors only; Raised KPI shown", async ({ page }) => {
    await open(page, `/w/${WS}/overview`);
    await previewRole(page, "FINANCE");
    const tabs = page.getByRole("navigation", { name: "Sections" }).getByRole("link");
    await expect(tabs).toHaveText(["Overview", "Events", "Geo-Intelligence", "Donors"]);
    await expect(page.getByText("Raised", { exact: true })).toBeVisible();
    await tab(page, "Donors");
    await expect(page.getByText(/OWNER & FINANCE ONLY/)).toBeVisible(SLOW);
  });
});
