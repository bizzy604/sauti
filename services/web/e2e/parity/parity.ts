/**
 * Visual parity harness (03 §12.4, CLAUDE.md "Evidence or it didn't happen"). For each designed screen:
 * screenshot the prototype (design/reference/*.dc.html via file://) and the app route at the same viewport
 * with the frozen clock, pixel-diff them, and write prototype.png / app.png / diff.png / result.json to
 * /tmp/sauti-parity/critique/<screen>/, plus report.md. Evidence only: no threshold fails the run, because the
 * accepted text deltas (03 §6.2) and the prototype-vs-data deltas are known.
 */
import { test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

const MOCK_NOW = new Date("2026-06-28T09:30:00+03:00");
const OUT = path.resolve("/tmp/sauti-parity/critique");
const REF = path.resolve(__dirname, "../../../../design/reference");
const WS = "ekusi-senate-2027";

interface Screen { key: string; file: string; route: string; viewport?: { width: number; height: number }; clip?: { x: number; y: number; width: number; height: number } }
const SCREENS: Screen[] = [
  { key: "overview", file: "Sauti Dashboard.dc.html", route: `/w/${WS}/overview` },
  { key: "supporters", file: "Sauti Supporters.dc.html", route: `/w/${WS}/supporters` },
  { key: "messages", file: "Sauti Messages.dc.html", route: `/w/${WS}/messages` },
  { key: "field-ops", file: "Sauti Field Ops.dc.html", route: `/w/${WS}/field-ops` },
  { key: "events", file: "Sauti Events.dc.html", route: `/w/${WS}/events?month=2026-07` },
  { key: "agents", file: "Sauti Volunteers.dc.html", route: `/w/${WS}/agents` },
  { key: "geo", file: "Sauti Geo-Intelligence.dc.html", route: `/w/${WS}/geo?unit=wd_kerio-delta` },
  { key: "donors", file: "Sauti Donors.dc.html", route: `/w/${WS}/donors` },
  { key: "crm", file: "Sauti Constituent CRM.dc.html", route: "/w/office-ekusi-lore/crm" },
  { key: "settings", file: "Sauti Settings.dc.html", route: `/w/${WS}/settings/team` },
  // prototype frame at left:0; app at the phone viewport (approximate crop, see 03 §9.11 acceptance)
  { key: "mobile", file: "Sauti Candidate Mobile.dc.html", route: `/m/${WS}`, viewport: { width: 402, height: 874 }, clip: { x: 0, y: 0, width: 402, height: 874 } },
];

/** 03 §6.2 reconciliation table: text the parity critic must not count as a regression. */
const ACCEPTED_DELTAS = [
  "Days to poll 412 → 408 (computed at MOCK_NOW)",
  "“Saturday · 28 June” → “Sunday · 28 June”; “Wed Jul 02” → “Thu Jul 02”",
  "Schedule chips weekday text (computed from upcoming events)",
  "Events: no today ring in July (today is 28 June)",
  "“Kalokol Central” / “Kalokol Ward” → “Kalokol”; rally ward “Turkana Central” → “Lodwar Township”",
  "Last broadcast KES 338 → 339; draft cost KES 220 → 221 (ceil)",
  "Donors: “Review 6 unmatched” → “Review 3 unmatched”; header badge OWNER & FINANCE ONLY",
  "Agents: “Coordinator” → “Field coordinator”; Drivers chip added",
  "Rail: line icons (D-09) instead of dots; Constituent CRM rail item",
  "Geo/Overview legends show 4 bands with real thresholds",
];

async function shot(page: Page, url: string, viewport: { width: number; height: number }, clip?: Screen["clip"]): Promise<Buffer> {
  await page.setViewportSize(viewport);
  await page.goto(url);
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(800);
  return page.screenshot({ clip, animations: "disabled" });
}

const rows: { key: string; diffPct: number; size: string }[] = [];

test.describe.configure({ mode: "serial" });

for (const s of SCREENS) {
  test(`parity: ${s.key}`, async ({ browser, baseURL }) => {
    const vp = s.viewport ?? { width: 1440, height: 900 };
    const protoCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const proto = await protoCtx.newPage();
    await proto.clock.setFixedTime(MOCK_NOW);
    const protoPng = await shot(proto, pathToFileURL(path.join(REF, s.file)).href, s.clip ? { width: 1440, height: 900 } : vp, s.clip);
    await protoCtx.close();

    const appCtx = await browser.newContext({ viewport: vp });
    await appCtx.addCookies([{ name: "sauti_session", value: "1", url: baseURL! }]);
    const app = await appCtx.newPage();
    await app.clock.setFixedTime(MOCK_NOW);
    const appPng = await shot(app, s.route, vp);
    await appCtx.close();

    const a = PNG.sync.read(protoPng), b = PNG.sync.read(appPng);
    const width = Math.min(a.width, b.width), height = Math.min(a.height, b.height);
    const crop = (p: PNG) => { const o = new PNG({ width, height }); PNG.bitblt(p, o, 0, 0, width, height, 0, 0); return o; };
    const ca = crop(a), cb = crop(b), diff = new PNG({ width, height });
    const mismatched = pixelmatch(ca.data, cb.data, diff.data, width, height, { threshold: 0.1 });
    const diffPct = Math.round((mismatched / (width * height)) * 10_000) / 100;

    const dir = path.join(OUT, s.key);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "prototype.png"), PNG.sync.write(ca));
    writeFileSync(path.join(dir, "app.png"), PNG.sync.write(cb));
    writeFileSync(path.join(dir, "diff.png"), PNG.sync.write(diff));
    writeFileSync(path.join(dir, "result.json"), JSON.stringify({ screen: s.key, prototype: s.file, route: s.route, width, height, mismatchedPixels: mismatched, diffPct, at: new Date().toISOString() }, null, 2));
    rows.push({ key: s.key, diffPct, size: `${width}×${height}` });
  });
}

test.afterAll(() => {
  mkdirSync(OUT, { recursive: true });
  const md = [
    "# Sauti visual parity report",
    "",
    `Generated ${new Date().toISOString()} · frozen clock ${MOCK_NOW.toISOString()} · pixelmatch threshold 0.1.`,
    "Evidence only (not a gate). Inspect each screen's diff.png next to prototype.png / app.png.",
    "",
    "| Screen | Size | Diff % |",
    "|---|---|---|",
    ...rows.map((r) => `| ${r.key} | ${r.size} | ${r.diffPct}% |`),
    "",
    "## Accepted text deltas (03 §6.2)",
    ...ACCEPTED_DELTAS.map((d) => `- ${d}`),
    "",
  ].join("\n");
  writeFileSync(path.join(OUT, "report.md"), md);
});
