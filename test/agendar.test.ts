import { describe, expect, test } from "vitest";
import { normalizarWhatsApp } from "../src/validacao.js";
import { criarCenario, marcar, servico } from "./ajuda.js";

describe("Agendar", () => {
  test("C16 — agenda, confirma na tela e manda confirmação no WhatsApp", async () => {
    const { agenda, carteiro } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    const r = await agenda.agendar({
      servicoId: corte,
      data: "2026-12-21",
      hora: "10:00",
      nome: "João",
      whatsapp: "(11) 91234-5678",
    });
    if (!r.ok) {
      expect.fail(r.erro);
    }
    expect(r.valor).toMatchObject({
      servico: "Corte",
      data: "2026-12-21",
      hora: "10:00",
    });
    expect(r.valor.linkCancelar).toMatch(
      /^https:\/\/agenda\.exemplo\.com\/cancelar\/[A-Za-z0-9_-]{20,}$/,
    );
    expect(carteiro.enviadas).toHaveLength(1);
    const msg = carteiro.enviadas[0];
    expect(msg?.para).toBe("+5511912345678");
    expect(msg?.texto).toContain("Corte");
    expect(msg?.texto).toContain("21/12/2026");
    expect(msg?.texto).toContain("10:00");
    expect(msg?.texto).toContain("Barbearia do Zé");
  });

  test.each([
    "11 91234-5678",
    "(11)912345678",
    "+55 11 91234 5678",
    "5511912345678",
  ])("C17 — %s vira +5511912345678", (numero) => {
    expect(normalizarWhatsApp(numero)).toEqual({
      ok: true,
      valor: "+5511912345678",
    });
  });

  test("C17 — telefone fixo com 8 dígitos também é aceito", () => {
    expect(normalizarWhatsApp("(21) 3333-4444")).toEqual({
      ok: true,
      valor: "+552133334444",
    });
  });

  test.each([
    "11 9123A-5678",
    "1234",
    "(00) 91234-5678",
    "(11) 81234-5678",
    "",
    "+1 415 555 1234",
  ])("C18 — número inválido (%s) não agenda", async (whatsapp) => {
    const { agenda, carteiro } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    const r = await agenda.agendar({
      servicoId: corte,
      data: "2026-12-21",
      hora: "10:00",
      nome: "João",
      whatsapp,
    });
    expect(r).toEqual({ ok: false, erro: "Número de WhatsApp inválido" });
    expect(carteiro.enviadas).toEqual([]);
    expect(agenda.agendaDoDia("2026-12-21").ativos).toEqual([]);
  });

  test.each(["", "   ", "a".repeat(81)])(
    "C19 — nome vazio ou enorme não agenda (%#)",
    async (nome) => {
      const { agenda } = criarCenario();
      const corte = servico(agenda, "Corte", 30);
      const r = await agenda.agendar({
        servicoId: corte,
        data: "2026-12-21",
        hora: "10:00",
        nome,
        whatsapp: "11912345678",
      });
      expect(r).toEqual({
        ok: false,
        erro: "Informe seu nome (até 80 caracteres)",
      });
    },
  );

  test("C19 — nome com acento e emoji aparece igual na agenda e na mensagem", async () => {
    const { agenda, carteiro } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    await marcar(
      agenda,
      corte,
      "2026-12-21",
      "10:00",
      "11912345678",
      "José Conceição 😀",
    );
    expect(agenda.agendaDoDia("2026-12-21").ativos[0]?.cliente).toBe(
      "José Conceição 😀",
    );
    expect(carteiro.enviadas[0]?.texto).toContain("José Conceição 😀");
  });

  test("C20 — dois clientes no mesmo horário: só um consegue", async () => {
    const { agenda } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    const pedido = (whatsapp: string, nome: string) =>
      agenda.agendar({
        servicoId: corte,
        data: "2026-12-21",
        hora: "10:00",
        nome,
        whatsapp,
      });
    const [a, b] = await Promise.all([
      pedido("11911111111", "Ana"),
      pedido("11922222222", "Bia"),
    ]);
    const resultados = [a, b];
    expect(resultados.filter((r) => r.ok)).toHaveLength(1);
    expect(resultados.filter((r) => !r.ok)).toEqual([
      {
        ok: false,
        erro: "Esse horário acabou de ser ocupado, escolha outro",
      },
    ]);
    expect(agenda.agendaDoDia("2026-12-21").ativos).toHaveLength(1);
  });

  test("C21 — horário que deixou de existir (dia bloqueado depois)", async () => {
    const { agenda } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    agenda.bloquearDia("2026-12-21");
    const r = await agenda.agendar({
      servicoId: corte,
      data: "2026-12-21",
      hora: "10:00",
      nome: "João",
      whatsapp: "11912345678",
    });
    expect(r).toEqual({
      ok: false,
      erro: "Esse horário não está mais disponível",
    });
  });

  test.each([
    ["fora da grade", "2026-12-21", "10:15"],
    ["depois do expediente", "2026-12-21", "18:00"],
    ["domingo", "2026-12-20", "10:00"],
    ["no passado", "2026-12-18", "10:00"],
    ["data inválida", "2026-13-40", "10:00"],
  ])("C21 — horário fora da lista (%s) é recusado", async (_, data, hora) => {
    const { agenda } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    const r = await agenda.agendar({
      servicoId: corte,
      data,
      hora,
      nome: "João",
      whatsapp: "11912345678",
    });
    expect(r).toEqual({
      ok: false,
      erro: "Esse horário não está mais disponível",
    });
  });

  test("C21 — serviço inexistente é recusado", async () => {
    const { agenda } = criarCenario();
    const r = await agenda.agendar({
      servicoId: "nao-existe",
      data: "2026-12-21",
      hora: "10:00",
      nome: "João",
      whatsapp: "11912345678",
    });
    expect(r.ok).toBe(false);
  });

  test("C22 — no máximo 3 agendamentos futuros por número", async () => {
    const { agenda } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    await marcar(agenda, corte, "2026-12-21", "09:00");
    await marcar(agenda, corte, "2026-12-22", "09:00");
    await marcar(agenda, corte, "2026-12-23", "09:00");
    const r = await agenda.agendar({
      servicoId: corte,
      data: "2026-12-24",
      hora: "09:00",
      nome: "João",
      whatsapp: "+55 11 91234-5678",
    });
    expect(r).toEqual({
      ok: false,
      erro: "Você já tem 3 horários marcados. Cancele um para marcar outro",
    });
  });

  test("C22 — agendamento cancelado não conta no limite", async () => {
    const { agenda } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    const primeiro = await marcar(agenda, corte, "2026-12-21", "09:00");
    await marcar(agenda, corte, "2026-12-22", "09:00");
    await marcar(agenda, corte, "2026-12-23", "09:00");
    await agenda.cancelarPeloDono(primeiro);
    expect(
      (
        await agenda.agendar({
          servicoId: corte,
          data: "2026-12-24",
          hora: "09:00",
          nome: "João",
          whatsapp: "11912345678",
        })
      ).ok,
    ).toBe(true);
  });
});
