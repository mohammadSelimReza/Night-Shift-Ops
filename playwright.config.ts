import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  use: { baseURL: "http://127.0.0.1:7200", viewport: { width: 1400, height: 900 } },
  webServer: { command: "npm run build && npx tsx server/index.ts", url: "http://127.0.0.1:7200/api/health", reuseExistingServer: true, timeout: 120_000 },
});
