import { defineConfig } from "@playwright/test";

/**
 * E2E lane (03 §12.3). Not part of `pnpm test` (the gate lane is vitest only). Runs the system Chrome
 * (`channel: "chrome"`), so no browser download is needed. Reuses the dev server on :3000 when it is up.
 */
export default defineConfig({
  testDir: "./e2e",
  testIgnore: ["parity/**"],
  outputDir: "test-results",
  fullyParallel: false,
  workers: 2,
  retries: process.env.CI ? 1 : 0,
  timeout: 180_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { outputFolder: "test-results/html", open: "never" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "pnpm dev",
    url: "http://localhost:3000/login",
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
