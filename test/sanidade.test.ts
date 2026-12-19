import { expect, test } from "vitest";
import { nome } from "../src/index.js";

test("ferramentas funcionam", () => {
  expect(nome).toBe("Agenda Zap");
});
