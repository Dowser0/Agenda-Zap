import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { criarCenario, marcar, servico } from "./ajuda.js";

describe("Lembretes por WhatsApp", () => {
  test("C23 — lembrete 24 horas antes, com os dados e o link de cancelar", async () => {
    const { agenda, relogio, carteiro } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    await marcar(agenda, corte, "2026-12-22", "15:00");
    expect(carteiro.enviadas).toHaveLength(1); // confirmação

    relogio.irPara("2026-12-21T14:59");
    await agenda.processarMensagens();
    expect(carteiro.enviadas).toHaveLength(1);

    relogio.irPara("2026-12-21T15:00");
    await agenda.processarMensagens();
    expect(carteiro.enviadas).toHaveLength(2);
    const lembrete = carteiro.enviadas[1];
    expect(lembrete?.para).toBe("+5511912345678");
    expect(lembrete?.texto).toContain("Barbearia do Zé");
    expect(lembrete?.texto).toContain("Corte");
    expect(lembrete?.texto).toContain("22/12/2026");
    expect(lembrete?.texto).toContain("15:00");
    expect(lembrete?.texto).toMatch(
      /https:\/\/agenda\.exemplo\.com\/cancelar\/[A-Za-z0-9_-]{20,}/,
    );
  });

  test("C24 — lembrete 2 horas antes", async () => {
    const { agenda, relogio, carteiro } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    await marcar(agenda, corte, "2026-12-22", "15:00");
    relogio.irPara("2026-12-21T15:00");
    await agenda.processarMensagens();
    relogio.irPara("2026-12-22T12:59");
    await agenda.processarMensagens();
    expect(carteiro.enviadas).toHaveLength(2);
    relogio.irPara("2026-12-22T13:00");
    await agenda.processarMensagens();
    expect(carteiro.enviadas).toHaveLength(3);
    expect(carteiro.enviadas[2]?.texto).toContain("15:00");
  });

  test("C25 — agendado em cima da hora: só a confirmação", async () => {
    const { agenda, relogio, carteiro } = criarCenario({
      agora: "2026-12-22T14:00",
    });
    const corte = servico(agenda, "Corte", 30);
    await marcar(agenda, corte, "2026-12-22", "15:00");
    for (const momento of [
      "2026-12-22T14:00",
      "2026-12-22T14:30",
      "2026-12-22T15:00",
    ]) {
      relogio.irPara(momento);
      await agenda.processarMensagens();
    }
    expect(carteiro.enviadas).toHaveLength(1);
  });

  test("C26 — lembrete nunca sai duas vezes, nem depois de reiniciar", async () => {
    const pasta = mkdtempSync(join(tmpdir(), "agenda-zap-"));
    const banco = join(pasta, "agenda.db");
    try {
      const primeiro = criarCenario({ banco });
      const corte = servico(primeiro.agenda, "Corte", 30);
      await marcar(primeiro.agenda, corte, "2026-12-22", "15:00");
      primeiro.relogio.irPara("2026-12-21T15:00");
      await primeiro.agenda.processarMensagens();
      await primeiro.agenda.processarMensagens();
      expect(primeiro.carteiro.enviadas).toHaveLength(2);
      primeiro.agenda.fechar();

      const reiniciado = criarCenario({ banco, agora: "2026-12-21T15:05" });
      await reiniciado.agenda.processarMensagens();
      expect(reiniciado.carteiro.enviadas).toEqual([]);
      reiniciado.agenda.fechar();
    } finally {
      rmSync(pasta, { recursive: true, force: true });
    }
  });

  test("C27 — WhatsApp fora do ar: 3 tentativas, depois aparece no painel", async () => {
    const { agenda, relogio, carteiro } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    const id = await marcar(agenda, corte, "2026-12-22", "15:00");
    carteiro.foraDoAr = true;
    carteiro.tentativas = 0;

    relogio.irPara("2026-12-21T15:00");
    await agenda.processarMensagens();
    expect(carteiro.tentativas).toBe(1);
    // Antes do intervalo de 5 minutos, não tenta de novo.
    relogio.irPara("2026-12-21T15:02");
    await agenda.processarMensagens();
    expect(carteiro.tentativas).toBe(1);
    relogio.irPara("2026-12-21T15:05");
    await agenda.processarMensagens();
    relogio.irPara("2026-12-21T15:10");
    await agenda.processarMensagens();
    expect(carteiro.tentativas).toBe(3);
    relogio.irPara("2026-12-21T15:30");
    await agenda.processarMensagens();
    expect(carteiro.tentativas).toBe(3);

    expect(agenda.mensagensComFalha()).toEqual([
      {
        agendamentoId: id,
        para: "+5511912345678",
        tipo: "lembrete-24h",
        tentativas: 3,
      },
    ]);
    expect(agenda.agendaDoDia("2026-12-22").ativos.map((a) => a.id)).toEqual([
      id,
    ]);
  });

  test("C27 — falha na confirmação não impede o agendamento", async () => {
    const { agenda, carteiro } = criarCenario();
    carteiro.foraDoAr = true;
    const corte = servico(agenda, "Corte", 30);
    const r = await agenda.agendar({
      servicoId: corte,
      data: "2026-12-22",
      hora: "15:00",
      nome: "João",
      whatsapp: "11912345678",
    });
    expect(r.ok).toBe(true);
    expect(agenda.agendaDoDia("2026-12-22").ativos).toHaveLength(1);
  });

  test("C27 — se voltar a funcionar na 2ª tentativa, o lembrete sai", async () => {
    const { agenda, relogio, carteiro } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    await marcar(agenda, corte, "2026-12-22", "15:00");
    carteiro.foraDoAr = true;
    relogio.irPara("2026-12-21T15:00");
    await agenda.processarMensagens();
    carteiro.foraDoAr = false;
    relogio.irPara("2026-12-21T15:05");
    await agenda.processarMensagens();
    expect(carteiro.enviadas).toHaveLength(2);
    expect(agenda.mensagensComFalha()).toEqual([]);
  });

  test("C28 — agendamento cancelado não recebe lembrete", async () => {
    const { agenda, relogio, carteiro } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    const id = await marcar(agenda, corte, "2026-12-22", "15:00");
    await agenda.cancelarPeloDono(id);
    const antes = carteiro.enviadas.length;
    for (const momento of ["2026-12-21T15:00", "2026-12-22T13:00"]) {
      relogio.irPara(momento);
      await agenda.processarMensagens();
    }
    expect(carteiro.enviadas).toHaveLength(antes);
  });

  test("C29 — fuso: servidor em UTC, lembrete de 2h às 07:00 local", async () => {
    const { agenda, relogio, carteiro } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    await marcar(agenda, corte, "2026-12-22", "09:00");
    relogio.irPara("2026-12-21T09:00");
    await agenda.processarMensagens();
    expect(carteiro.enviadas).toHaveLength(2);
    // 06:59 em São Paulo = 09:59 UTC
    relogio.irPara("2026-12-22T06:59");
    await agenda.processarMensagens();
    expect(carteiro.enviadas).toHaveLength(2);
    relogio.irPara("2026-12-22T07:00");
    await agenda.processarMensagens();
    expect(carteiro.enviadas).toHaveLength(3);
    expect(carteiro.enviadas[2]?.texto).toContain("09:00");
    expect(carteiro.enviadas[2]?.texto).not.toContain("12:00");
  });
});
