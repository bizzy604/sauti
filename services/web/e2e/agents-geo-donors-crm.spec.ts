import { dialog, expect, OFFICE, open, SLOW, test, WS } from "./fixtures";

test.describe("Agents (03 §9.6)", () => {
  test("Assign from a coverage gap pre-fills the ward; duplicate phone is caught; register adds to roster", async ({ page }) => {
    await open(page, `/w/${WS}/agents`);
    const roles = page.getByRole("group", { name: "Filter by role" });
    await expect(roles.getByRole("button", { name: /^All\s*8$/ })).toBeVisible(SLOW);
    await page.getByRole("button", { name: "Assign an agent to Kerio Delta" }).click();
    const d = dialog(page);
    await expect(d.getByRole("button", { name: "Kerio Delta", pressed: true })).toBeVisible();
    await expect(d.getByRole("button", { name: "Add name & phone" })).toBeDisabled();
    await d.getByPlaceholder("Full name").fill("Lokol Ekeno");
    await d.getByLabel(/^Phone/).fill("0720551902");
    await expect(d.getByRole("button", { name: "Already an agent" })).toBeDisabled();
    await d.getByLabel(/^Phone/).fill("0711 222 333");
    await d.getByRole("button", { name: "Register & send invite" }).click();
    await expect(page.getByRole("status")).toHaveText(/Invite sent to Lokol Ekeno/);
    await expect(roles.getByRole("button", { name: /^All\s*9$/ })).toBeVisible();
  });
});

test.describe("Geo-Intelligence (03 §9.7)", () => {
  test("drill county → constituency → ward, back by breadcrumb; Message this ward deep link", async ({ page }) => {
    await open(page, `/w/${WS}/geo?level=county`);
    const map = page.getByRole("region", { name: "Map" });
    await map.getByRole("button", { name: /^Turkana, Coverage/ }).click();
    await expect(page).toHaveURL(/level=constituency/, SLOW);
    await expect(map.getByRole("button", { name: /^Turkana (North|West|Central|South|East)/ })).toHaveCount(5);
    await map.getByRole("button", { name: /^Turkana Central/ }).click();
    await expect(page).toHaveURL(/level=ward&parent=Turkana\+Central/);
    await expect(map.getByRole("button", { name: /Turkana Central, Coverage/ })).toHaveCount(5);
    await map.getByRole("button", { name: /^Kalokol · Turkana Central/ }).click();
    await expect(page.getByRole("heading", { name: "Kalokol Ward" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Message this ward/ })).toHaveAttribute("href", `/w/${WS}/messages?ward=Kalokol`);
    await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("button", { name: "Turkana County" }).click();
    await expect(page).toHaveURL(/level=county/);
  });

  test("layer switch changes the legend; table view lists 30 wards", async ({ page }) => {
    await open(page, `/w/${WS}/geo`);
    await page.getByRole("button", { name: "SMS rate", exact: true }).click();
    await expect(page.getByText(">95%")).toBeVisible(SLOW);
    await page.getByRole("button", { name: "Table view" }).click();
    await expect(page.getByRole("table").getByRole("row")).toHaveCount(31);
  });
});

test.describe("Donors (03 §9.8)", () => {
  test("M-Pesa verify states gate Record donation; a match records and moves the total", async ({ page }) => {
    await open(page, `/w/${WS}/donors`);
    await expect(page.getByText(/OWNER & FINANCE ONLY/)).toBeVisible(SLOW);
    await page.getByRole("button", { name: /Log Donation/ }).click();
    const d = dialog(page);
    await d.getByLabel("Donor name").fill("Lokiru Ekal");
    const amount = d.getByLabel("Amount (KES)");
    const code = d.getByLabel("M-Pesa transaction code");
    const verify = async (c: string, a: string) => { await amount.fill(a); await code.fill(c); await d.getByRole("button", { name: /Verify|Retry/ }).click(); };
    await verify("BAD", "2500");
    await expect(d.getByText(/M-Pesa codes are 10 letters and digits/)).toBeVisible();
    await expect(d.getByRole("button", { name: "Verify M-Pesa first" })).toBeDisabled();
    await verify("SI60AB1234", "2000");
    await expect(d.getByText(/Daraja shows KES 2,500/)).toBeVisible();
    await verify("SI47KL2901", "5000");
    await expect(d.getByText(/Already recorded for Akiru Lokol/)).toBeVisible();
    await verify("SI99ZZ0000", "2500");
    await expect(d.getByText(/No M-Pesa payment with this code/)).toBeVisible();
    await verify("SI60AB1234", "2500");
    await expect(d.getByText(/Matched an inbound M-Pesa payment of KES 2,500/)).toBeVisible();
    await d.getByRole("button", { name: "Record donation" }).click();
    await expect(page.getByRole("status")).toHaveText(/Donation recorded · KES 2,500 from Lokiru Ekal/);
    await expect(page.getByText(/KES 217K this week/)).toBeVisible();
  });
});

test.describe("Constituent CRM (03 §9.9)", () => {
  test("dropping a card on Resolved opens the resolve modal (never silent); Send SMS & Resolve", async ({ page }) => {
    await open(page, `/w/${OFFICE}/crm`);
    const resolved = page.getByRole("region", { name: "Resolved column" });
    await expect(resolved).toBeVisible(SLOW);
    const card = page.locator("[draggable=true]").filter({ hasText: "Kalokol Primary roof damaged in storm" });
    await card.dragTo(resolved);
    const d = dialog(page);
    await expect(d.getByText("Resolve & notify constituent")).toBeVisible();
    await expect(d.getByText(/1 part · GSM-7/)).toBeVisible();
    await d.getByRole("button", { name: "Send SMS & Resolve" }).click();
    await expect(resolved.getByText("Kalokol Primary roof damaged in storm")).toBeVisible();
  });

  test("a pending-consent case resolves without SMS via the keyboard Move to… menu", async ({ page }) => {
    await open(page, `/w/${OFFICE}/crm`);
    await page.getByRole("button", { name: "Move issue 1051 to…" }).click(SLOW);
    await page.getByRole("menuitem", { name: /Resolved/ }).click();
    const d = dialog(page);
    await expect(d.getByText("Resolve without SMS", { exact: false }).first()).toBeVisible();
    await expect(d.getByText(/NO SMS is sent/)).toBeVisible();
  });
});
