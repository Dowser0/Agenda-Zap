import { describe, expect, test } from "vitest";
import { criarCenario, servico } from "./ajuda.js";

describe("Configuração do negócio", () => {
  test("C01 — cadastrar serviço aparece na lista", () => {
    const { agenda } = criarCenario();
    expect(agenda.listarServicos()).toEqual([]);
    const r = agenda.cadastrarServico("Corte", 30);
    expect(r.ok).toBe(true);
    expect(agenda.listarServicos().map((s) => s.rotulo)).toEqual([
      "Corte — 30 min",
    ]);
  });

  test.each([0, -10, 12.5, 481, Number.NaN])(
    "C02 — duração inválida (%s) não salva",
    (minutos) => {
      const { agenda } = criarCenario();
      const r = agenda.cadastrarServico("Corte", minutos);
      expect(r).toEqual({
        ok: false,
        erro: "Duração deve ser um número inteiro entre 5 e 480 minutos",
      });
      expect(agenda.listarServicos()).toEqual([]);
    },
  );

  test("C02 — limites 5 e 480 são aceitos", () => {
    const { agenda } = criarCenario();
    expect(agenda.cadastrarServico("Rápido", 5).ok).toBe(true);
    expect(agenda.cadastrarServico("Dia de noiva", 480).ok).toBe(true);
  });

  test("C03 — nome com acento e emoji é salvo igual", () => {
    const { agenda } = criarCenario();
    servico(agenda, "Barba & Bigode ✂️", 20);
    expect(agenda.listarServicos()[0]?.nome).toBe("Barba & Bigode ✂️");
  });

  test.each(["", "   ", "x".repeat(61)])(
    "C04 — nome de serviço vazio ou enorme não salva (%#)",
    (nome) => {
      const { agenda } = criarCenario();
      expect(agenda.cadastrarServico(nome, 30)).toEqual({
        ok: false,
        erro: "Nome deve ter entre 1 e 60 caracteres",
      });
      expect(agenda.listarServicos()).toEqual([]);
    },
  );

  test("C04 — nome com exatamente 60 caracteres é aceito", () => {
    const { agenda } = criarCenario();
    expect(agenda.cadastrarServico("x".repeat(60), 30).ok).toBe(true);
  });

  test("C05 — horários só dentro do funcionamento; domingo fechado", () => {
    const { agenda } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    const sabado = agenda.horariosDoDia(corte, "2026-12-26");
    expect(sabado.situacao).toBe("ok");
    if (sabado.situacao === "ok") {
      expect(sabado.horarios[0]).toBe("09:00");
      expect(sabado.horarios.at(-1)).toBe("12:30");
    }
    const segunda = agenda.horariosDoDia(corte, "2026-12-21");
    if (segunda.situacao === "ok") {
      expect(segunda.horarios[0]).toBe("09:00");
      expect(segunda.horarios.at(-1)).toBe("17:30");
    } else {
      expect.fail("segunda deveria ter horários");
    }
    expect(agenda.horariosDoDia(corte, "2026-12-20")).toEqual({
      situacao: "fechado",
      aviso: "Fechado neste dia",
    });
  });

  test("C06 — horário invertido não salva", () => {
    const { agenda } = criarCenario();
    const r = agenda.definirFuncionamento({
      seg: { abre: "18:00", fecha: "09:00" },
    });
    expect(r).toEqual({
      ok: false,
      erro: "O fechamento deve ser depois da abertura",
    });
    const corte = servico(agenda, "Corte", 30);
    expect(agenda.horariosDoDia(corte, "2026-12-21").situacao).toBe("ok");
  });

  test("C06 — horário em formato inválido não salva", () => {
    const { agenda } = criarCenario();
    expect(
      agenda.definirFuncionamento({ seg: { abre: "9h", fecha: "25:00" } }).ok,
    ).toBe(false);
  });

  test("C07 — dia bloqueado não oferece horários", () => {
    const { agenda } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    expect(agenda.horariosDoDia(corte, "2026-12-25").situacao).toBe("ok");
    expect(agenda.bloquearDia("2026-12-25").ok).toBe(true);
    expect(agenda.horariosDoDia(corte, "2026-12-25")).toEqual({
      situacao: "bloqueado",
      aviso: "Fechado neste dia",
    });
  });

  test("C07 — data inválida no bloqueio é recusada", () => {
    const { agenda } = criarCenario();
    expect(agenda.bloquearDia("2026-02-30").ok).toBe(false);
  });
});
