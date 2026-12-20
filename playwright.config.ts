import { defineConfig } from "@playwright/test";

const PORT = 7290;

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  workers: 1,
  use: { baseURL: `http://127.0.0.1:${PORT}`, viewport: { width: 1400, height: 900 } },
  webServer: {
    command: "rm -f data/e2e-save.json && (docker rm -f dq-e2e >/dev/null 2>&1 || true) && npm run build && npx tsx server/index.ts",
    env: { PORT: String(PORT), DQ_SAVE: "data/e2e-save.json", DQ_CONTAINER: "dq-e2e", AI_API_KEY: "" },
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
