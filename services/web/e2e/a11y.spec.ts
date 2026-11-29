import AxeBuilder from "@axe-core/playwright";
import { expect, OFFICE, open, test, WS } from "./fixtures";

/** WCAG 2 A/AA scan of every main route (03 §12.5). Fails on serious or critical violations. */
const ROUTES = [
  `/w/${WS}/overview`, `/w/${WS}/supporters`, `/w/${WS}/messages`, `/w/${WS}/messages/brd_rally`, `/w/${WS}/field-ops`,
  `/w/${WS}/events`, `/w/${WS}/agents`, `/w/${WS}/geo`, `/w/${WS}/donors`, `/w/${WS}/settings/team`, `/w/${WS}/settings/compliance`,
  `/w/${OFFICE}/crm`, `/w/${OFFICE}/constituents`, `/m/${WS}`, `/m/${WS}/briefing`, "/account/security",
];
const PUBLIC = ["/login", "/forgot", `/join/${WS}`];

for (const path of [...ROUTES, ...PUBLIC]) {
  test(`axe: ${path}`, async ({ page }) => {
    await open(page, path);
    await page.waitForLoadState("networkidle");
    const r = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .exclude("nextjs-portal") // Next.js dev overlay, not app UI
      .analyze();
    const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    const summary = bad.map((v) => `${v.impact} ${v.id} (${v.nodes.length}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
    expect(summary, `serious/critical axe violations on ${path}`).toEqual([]);
  });
}
