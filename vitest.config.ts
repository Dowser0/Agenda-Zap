import { defineConfig } from "vitest/config";

// Roda os testes num fuso que não é o do negócio nem UTC, para pegar código
// que use sem querer o fuso do computador em vez do fuso do negócio.
process.env.TZ = "Asia/Tokyo";

export default defineConfig({
  test: { include: ["test/**/*.test.ts"] },
});
