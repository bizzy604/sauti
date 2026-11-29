import { dialog, expect, open, SLOW, test, WS } from "./fixtures";

const chip = (label: string, count: number) => new RegExp(`^${label}\\s*${count}$`);

test.describe("Supporters (03 §9.2)", () => {
  test.beforeEach(async ({ page }) => {
    await open(page, `/w/${WS}/supporters`);
    await expect(page.getByRole("button", { name: chip("All", 8) })).toBeVisible(SLOW);
  });

  test("import wizard: attestation gates Continue; 10 valid rows become PENDING", async ({ page }) => {
    await page.getByRole("button", { name: /Import CSV/ }).click();
    const d = dialog(page);
    await expect(d.getByRole("button", { name: "Choose a file first" })).toBeDisabled();
    await d.getByRole("button", { name: "Use sample file" }).click();
    await expect(d.getByText(/14 rows detected/)).toBeVisible();
    await d.getByRole("button", { name: "Upload & continue" }).click();
    await expect(d.getByText(/Detected 4 columns/)).toBeVisible();
    await d.getByRole("button", { name: "Continue" }).click();
    await expect(d.getByRole("button", { name: "Confirm the attestation" })).toBeDisabled();
    await d.getByRole("checkbox", { name: "DPA attestation" }).click();
    await d.getByRole("button", { name: "Continue" }).click();
    await expect(d.getByText("READY", { exact: true })).toBeVisible();
    await d.getByRole("button", { name: "Import 10 contacts" }).click();
    await expect(d.getByText("10 contacts imported")).toBeVisible();
    await d.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("button", { name: chip("All", 18) })).toBeVisible();
    await expect(page.getByRole("button", { name: chip("Pending", 12) })).toBeVisible();
  });

  test("add contact: duplicate phone blocked; in-person consent needs evidence", async ({ page }) => {
    await page.getByRole("button", { name: /Add Contact/ }).click();
    const d = dialog(page);
    await d.getByLabel("First name").fill("Lokaale");
    await d.getByLabel("Last name").fill("Ewoton");
    await d.getByLabel("Phone (+254)").fill("0712004118");
    await expect(d.getByRole("button", { name: "Phone already exists" })).toBeDisabled();
    await d.getByLabel("Phone (+254)").fill("0712 555 019");
    await expect(d.getByText(/Valid Kenyan number/)).toBeVisible();
    await d.getByRole("button", { name: "Opted-in (in person)" }).click();
    await expect(d.getByRole("button", { name: "Add an evidence note" })).toBeDisabled();
    await d.getByPlaceholder(/signed form at Kalokol baraza/).fill("signed form at Kalokol baraza, 12 Mar");
    await d.getByRole("button", { name: "Add contact" }).click();
    await expect(page.getByRole("status")).toHaveText(/Contact added/);
    await expect(page.getByRole("button", { name: chip("All", 9) })).toBeVisible();
    await expect(page.getByRole("button", { name: chip("Opted-in", 6) })).toBeVisible();
  });

  test("bulk remove shows Undo; Undo restores; erase needs the typed count", async ({ page }) => {
    const boxes = page.getByRole("main").getByRole("checkbox");
    await boxes.nth(1).click();
    await boxes.nth(2).click();
    await boxes.nth(3).click();
    await expect(page.getByText("3 selected")).toBeVisible();
    await page.getByRole("button", { name: /Delete/ }).click();
    const d = dialog(page);
    await d.getByRole("button", { name: /Erase · DPA/ }).click();
    await expect(d.getByRole("button", { name: "Type 3 to confirm" })).toBeDisabled();
    await d.getByRole("button", { name: /Remove · recoverable/ }).click();
    await d.getByRole("button", { name: "Remove 3" }).click();
    await expect(page.getByRole("button", { name: chip("All", 5) })).toBeVisible();
    await page.getByRole("status").getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("button", { name: chip("All", 8) })).toBeVisible();
  });

  test("bulk Message hands the selection to the composer and reports skipped contacts", async ({ page }) => {
    for (const name of ["Akiru Lokol", "Mary Ekomwa", "Grace Ewoi"]) {
      await page.getByRole("main").getByText(name, { exact: true }).locator("xpath=ancestor::*[.//*[@role='checkbox']][1]").getByRole("checkbox").click();
    }
    await expect(page.getByText("3 selected")).toBeVisible();
    await page.getByRole("button", { name: /✉ Message/ }).click();
    await expect(page).toHaveURL(/messages\?audience=selection:/, SLOW);
    await expect(page.getByText("3 selected · 1 opted-in will receive · 2 skipped (pending/revoked)")).toBeVisible(SLOW);
  });
});
