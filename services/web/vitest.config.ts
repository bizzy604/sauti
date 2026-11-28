import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Gate tests for pure logic in services/web (calendar math, simulators, parsers, layers).
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["src/**/*.test.ts"], environment: "node" },
});
