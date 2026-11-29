import { defineConfig } from "@playwright/test";

/** Visual parity evidence (03 §12.4). Not a gate: writes screenshots + diff % under /tmp/sauti-parity/critique/. */
export default defineConfig({
  testDir: ".",
  testMatch: "parity.ts",
  outputDir: "../../test-results/parity",
  workers: 1,
  timeout: 180_000,
  reporter: [["list"]],
  use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000", channel: "chrome", viewport: { width: 1440, height: 900 } },
  webServer: { command: "pnpm dev", url: "http://localhost:3000/login", reuseExistingServer: true, timeout: 180_000, cwd: "../.." },
});
