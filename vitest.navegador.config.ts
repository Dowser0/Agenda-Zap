import { defineConfig } from "vitest/config";

process.env.TZ = "Asia/Tokyo";

export default defineConfig({
  test: { include: ["test-navegador/**/*.test.ts"], testTimeout: 30_000 },
});
