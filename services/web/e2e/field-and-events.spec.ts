import { dialog, expect, open, SLOW, test, WS } from "./fixtures";
import type { Page } from "@playwright/test";

async function ussd(page: Page, input: string) {
  const phone = page.getByRole("application", { name: /USSD phone simulator/ });
  for (const d of input) await phone.getByRole("button", { name: `Key ${d}`, exact: true }).click();
  await phone.getByRole("button", { name: "OK", exact: true }).last().click();
}

test.describe("Field Ops (03 §9.4)", () => {
  test("USSD happy path logs canvassing with the agent's ward and feeds the log list", async ({ page }) => {
    await open(page, `/w/${WS}/field-ops`);
    const phone = page.getByRole("application", { name: /USSD phone simulator/ });
    await expect(phone).toBeVisible(SLOW);
    await expect(page.getByRole("button", { name: /^All · 6$/ })).toBeVisible();
    await phone.getByRole("button", { name: "Call", exact: true }).last().click();
    const screen = phone.locator("[aria-live]");
    await expect(screen).toContainText("Enter your 6-digit PIN");
    await ussd(page, "12345"); // 5 digits: PIN must be exactly 6
    await expect(screen).toContainText(/PIN/);
    await phone.getByRole("button", { name: "Clear", exact: true }).click();
    await ussd(page, "123456");
    await expect(screen).toContainText("Select Campaign");
    await ussd(page, "1");
    await expect(screen).toContainText("Log Type");
    await ussd(page, "1");
    await ussd(page, "47");
    await expect(screen).toContainText("Sentiment");
    await ussd(page, "1");
    await expect(screen).toContainText("Ward: Kalokol");
    await ussd(page, "1");
    await expect(screen).toContainText("Logged!");
    await expect(screen).toContainText("Ward: Kalokol");
    await expect(page.getByRole("button", { name: /^All · 7$/ })).toBeVisible();
  });

  test("incident: escalate needs a route; acknowledge; close needs a resolution note", async ({ page }) => {
    await open(page, `/w/${WS}/field-ops?incident=inc1`);
    const d = dialog(page);
    await expect(d.getByText("Water shortage at rally site")).toBeVisible(SLOW);
    await expect(d.getByRole("button", { name: "Select a route" })).toBeDisabled();
    await d.getByText("County Security Desk").click();
    await d.getByRole("button", { name: "Escalate & notify" }).click();
    await expect(d.getByText("ESCALATED")).toBeVisible();
    await expect(d.getByText(/Escalated by Akiru Lokol to County Security Desk/)).toBeVisible();
    await d.getByRole("button", { name: "Acknowledge" }).click();
    await expect(d.getByText("ACKNOWLEDGED")).toBeVisible();
    await d.getByRole("button", { name: "Close incident" }).click();
    await expect(d.getByRole("button", { name: "Add a resolution note" })).toBeDisabled();
    await d.getByRole("textbox").last().fill("Water bowser delivered by county");
    await d.getByRole("button", { name: "Close incident" }).click();
    await expect(d.getByText("CLOSED")).toBeVisible();
    await expect(d.getByText(/Closed by Akiru Lokol/)).toBeVisible();
  });
});

test.describe("Events (03 §9.5)", () => {
  test("plan event is gated on name + date; it appears on the calendar", async ({ page }) => {
    await open(page, `/w/${WS}/events`);
    await expect(page.getByText("July 2026")).toBeVisible(SLOW);
    await page.getByRole("button", { name: /Plan Event/ }).click();
    const d = dialog(page);
    await expect(d.getByRole("button", { name: "Add name & date" })).toBeDisabled();
    await d.getByRole("button", { name: "Press conference" }).click();
    await d.getByLabel("Event name").fill("Lodwar Press Briefing");
    await d.getByLabel("Date").fill("2026-07-02");
    await d.getByRole("button", { name: "Create event" }).click();
    await expect(page.getByRole("status")).toHaveText(/Lodwar Press Briefing created/);
    await expect(page.getByText(/8\s*PLANNED/i)).toBeVisible();
  });

  test("RSVP invite quotes opted-in recipients and cost, then links to the report", async ({ page }) => {
    await open(page, `/w/${WS}/events?event=ev2`);
    const drawer = dialog(page);
    await expect(drawer.getByText("Kalokol Community Baraza")).toBeVisible(SLOW);
    await drawer.getByRole("button", { name: /Send RSVP invite/ }).click();
    const q = dialog(page);
    await expect(q.getByText("412", { exact: true })).toBeVisible();
    await expect(q.getByText("KES 165")).toBeVisible();
    await q.getByRole("button", { name: "Send to 412" }).click();
    await expect(page.getByText(/Invite sent/)).toBeVisible();
    await expect(page.getByRole("link", { name: /report/ }).first()).toHaveAttribute("href", /\/messages\/brd_/);
  });
});
