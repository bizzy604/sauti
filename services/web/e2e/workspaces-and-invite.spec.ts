import { encodeInvite, inviteExpiry } from "@sauti/provisioning";
import { dialog, expect, MOCK_NOW, open, SLOW, tab, test, WS } from "./fixtures";
import type { Page } from "@playwright/test";

async function wizard(page: Page, seat: string, area: string) {
  const d = dialog(page);
  await d.getByText(seat, { exact: true }).click();
  await d.getByRole("button", { name: "Continue" }).click();
  await d.getByRole("option", { name: area, exact: true }).click();
  await d.getByRole("button", { name: "Continue" }).click();
  return d;
}

async function switchTo(page: Page, workspaceName: RegExp) {
  await page.getByRole("banner").getByRole("button", { expanded: false }).first().click();
  await page.getByRole("menuitem", { name: workspaceName }).click();
}

test.describe("Create campaign wizard (03 §9.10) and workspace isolation (D-03)", () => {
  test("same seat + area is refused (409 seat-already-active); a new seat creates an empty workspace", async ({ page }) => {
    await open(page, `/w/${WS}/settings?section=campaigns&new=1`);
    await expect(dialog(page).getByText("New campaign workspace")).toBeVisible(SLOW);
    let d = await wizard(page, "Senator", "Turkana");
    await d.getByRole("button", { name: "Create workspace" }).click();
    await expect(d.getByText(/already has an active Senator campaign for Turkana County/)).toBeVisible();
    await d.getByRole("button", { name: "Back" }).click();
    await d.getByRole("button", { name: "Back" }).click();
    d = await wizard(page, "Governor", "Turkana");
    await expect(d.getByRole("textbox").first()).toHaveValue("Ekusi Lore — Turkana Governor 2027");
    await d.getByRole("button", { name: "Create workspace" }).click();
    await expect(page).toHaveURL(/\/w\/ekusi-lore-turkana-governor-2027\/overview/, SLOW);
    await expect(page.getByText("Set up this campaign")).toBeVisible(SLOW);
    await expect(page.getByText(/GETTING STARTED · 0 OF 4 DONE/i)).toBeVisible();
  });

  test("an agent registered in one workspace never appears in another, and survives switching back", async ({ page }) => {
    await open(page, `/w/${WS}/settings?section=campaigns&new=1`);
    const d = await wizard(page, "Governor", "Turkana");
    await d.getByRole("button", { name: "Create workspace" }).click();
    await expect(page.getByText("Set up this campaign")).toBeVisible(SLOW);

    await tab(page, "Agents");
    await page.getByRole("button", { name: /Register Agent/ }).click();
    const r = dialog(page);
    await r.getByPlaceholder("Full name").fill("Ekal Lomuria");
    await r.getByLabel(/^Phone/).fill("0722 909 101");
    await r.getByRole("button", { name: "Register & send invite" }).click();
    await expect(page.getByRole("main").getByText("Ekal Lomuria").first()).toBeVisible();

    await switchTo(page, /Ekusi Lore — Senate 2027/);
    await expect(page).toHaveURL(new RegExp(`/w/${WS}/overview`), SLOW);
    await tab(page, "Agents");
    await expect(page.getByRole("group", { name: "Filter by role" }).getByRole("button", { name: /^All\s*8$/ })).toBeVisible(SLOW);
    await expect(page.getByRole("main").getByText("Ekal Lomuria")).toHaveCount(0);

    await switchTo(page, /Turkana Governor 2027/);
    await expect(page.getByText(/1 OF 4 DONE/i)).toBeVisible(SLOW);
  });
});

test.describe("Account invite from the platform console (F-20, D-19)", () => {
  const invite = {
    v: 1 as const, inviteId: "inv_e2e", accountId: "acc_e2e", accountName: "Wanjiru Lokiru", kind: "CANDIDATE" as const, plan: "CONSTITUENCY" as const,
    ownerName: "Wanjiru Lokiru", ownerContact: "+254711456789", openingCreditCents: 500_000, invitedBy: "E2E (Sauti)",
    issuedAt: MOCK_NOW.toISOString(), expiresAt: inviteExpiry(MOCK_NOW),
  };

  test("accept → 2FA → /start → wizard → workspace with the opening credit as SMS units", async ({ anonPage: page }) => {
    await page.clock.setFixedTime(MOCK_NOW);
    await page.goto(`/invite/${encodeInvite(invite)}`);
    await expect(page.getByText("Karibu, Wanjiru")).toBeVisible(SLOW);
    await expect(page.getByText("+254 711 456 789")).toBeVisible();
    const pw = page.locator("input[type=password]");
    await pw.nth(0).fill("Turkana-2027!x");
    await pw.nth(1).fill("Turkana-2027!x");
    await page.getByRole("button", { name: "Accept & continue" }).click();
    await expect(page).toHaveURL(/\/onboarding\/2fa/, SLOW);
    await page.getByLabel("6-digit code").fill("482913");
    await page.getByRole("button", { name: "Verify" }).click();
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Finish set-up" }).click();
    await expect(page).toHaveURL(/\/start\?account=acc_e2e/, SLOW);
    await expect(page.getByText(/WANJIRU LOKIRU · CONSTITUENCY PLAN/i)).toBeVisible();
    await page.getByRole("button", { name: /Set up a campaign/ }).click();
    const d = await wizard(page, "Member of Parliament", "Turkana Central");
    await d.getByRole("button", { name: "Create workspace" }).click();
    await expect(page).toHaveURL(/\/w\/wanjiru-lokiru-turkana-central-mp-2027\/overview/, SLOW);
    await expect(page.getByText("12,500")).toBeVisible(SLOW);
  });

  test("an edited invite link is refused", async ({ anonPage: page }) => {
    const token = encodeInvite(invite);
    const [, body, sum] = token.split(".");
    await page.goto(`/invite/sv1.${body!.slice(0, -3)}AAA.${sum}`);
    await expect(page.getByText(/changed after it was sent/)).toBeVisible(SLOW);
  });
});
