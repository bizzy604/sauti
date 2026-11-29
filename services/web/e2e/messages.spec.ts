import { dialog, expect, open, SLOW, test, WS } from "./fixtures";

test.describe("Messages (03 §9.3)", () => {
  test.beforeEach(async ({ page }) => {
    await open(page, `/w/${WS}/messages`);
    await expect(page.getByText("Compose a message")).toBeVisible(SLOW);
  });

  test("default draft: 551 recipients, KES 221 (canonical estimate)", async ({ page }) => {
    const estimate = page.getByRole("region", { name: "Estimate" });
    // recipients and total segments both read 551 for a 1-part draft
    await expect(estimate.getByText("551", { exact: true })).toHaveCount(2);
    await expect(estimate.getByText("KES 221")).toBeVisible();
  });

  test("compose → review → send → report reaches SENT and debits the wallet", async ({ page }) => {
    await expect(page.getByText("48,210")).toBeVisible();
    await page.getByRole("button", { name: /Review & Send/ }).click();
    const d = dialog(page);
    await expect(d.getByText("Confirm before sending")).toBeVisible();
    await expect(d.getByText("551 opted-in")).toBeVisible();
    await d.getByRole("button", { name: "Send to 551" }).click();
    await expect(page).toHaveURL(/\/messages\/brd_/, SLOW);
    await expect(page.getByText("Dispatching your broadcast")).toBeVisible(SLOW);
    await expect(page.getByText("47,657")).toBeVisible();
    await expect(page.getByText("Broadcast delivered")).toBeVisible({ timeout: 20_000 });
  });

  test("schedule → scheduled report → cancel releases nothing billed", async ({ page }) => {
    // choosing "Schedule" opens the picker straight away
    await page.getByRole("group", { name: "Dispatch" }).getByRole("button", { name: "Schedule", exact: true }).click();
    const picker = dialog(page);
    await expect(picker.getByText("Schedule dispatch").first()).toBeVisible();
    await expect(picker.getByText("EAT (GMT+3)", { exact: false })).toBeVisible();
    await picker.getByRole("button", { name: "Thu Jul 02" }).click();
    await picker.getByRole("button", { name: "10:00" }).click();
    await picker.getByRole("button", { name: "Set schedule" }).click();
    await page.getByRole("button", { name: /Review & Send/ }).click();
    const review = dialog(page);
    await expect(review.getByText(/Thu Jul 02 at 10:00/).first()).toBeVisible();
    await review.getByRole("button", { name: "Schedule send" }).click();
    await expect(page.getByText("Broadcast scheduled")).toBeVisible(SLOW);
    await expect(page.getByText("48,210")).toBeVisible();
    await page.getByRole("main").getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page.getByText("Broadcast cancelled")).toBeVisible();
    await expect(page.getByText(/Nothing was sent or billed/)).toBeVisible();
  });

  test("AI assist offers variants; Use this + Undo restores the draft", async ({ page }) => {
    const body = page.getByLabel("Message body");
    const original = await body.inputValue();
    await page.getByRole("button", { name: /AI assist/ }).click();
    await page.getByRole("button", { name: "Use this" }).first().click();
    await expect(body).not.toHaveValue(original);
    await page.getByRole("button", { name: /Undo AI rewrite/ }).click();
    await expect(body).toHaveValue(original);
  });
});
