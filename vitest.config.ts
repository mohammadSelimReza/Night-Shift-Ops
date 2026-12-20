import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { include: ["{shared,server,client}/**/*.test.{ts,tsx}"], testTimeout: 30_000, hookTimeout: 120_000 },
});
