import { describe, expect, test } from "vitest";
import { MODELOS } from "../src/mensagens.js";

// C80 — a Meta recusa modelos que começam ou terminam com uma variável, ou
// que pulam números ({{1}}, {{3}} sem {{2}}).
describe("C80 — modelos aceitos pela Meta", () => {
  for (const [tipo, texto] of Object.entries(MODELOS)) {
    test(tipo, () => {
      expect(texto.trim()).not.toMatch(/^\{\{\d+\}\}/);
      expect(texto.trim()).not.toMatch(/\{\{\d+\}\}[.!?]?$/);
      const numeros = [...texto.matchAll(/\{\{(\d+)\}\}/g)].map((m) =>
        Number(m[1]),
      );
      expect(numeros).toEqual(numeros.map((_, i) => i + 1));
      expect(texto.length).toBeLessThanOrEqual(1024);
    });
  }
});
